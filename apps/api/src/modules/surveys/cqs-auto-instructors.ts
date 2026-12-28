import type { Prisma } from "@prisma/client";
import { CqsMappingSchema, cqsMappingIssues } from "@epi/shared";
import { courseResponseIssues } from "./course-context.js";
import { responseGroupingContext } from "./response-context.js";
import { extractCqsObservations } from "./cqs-extraction.js";

/** Names are only linked within a validated course; matching uses the complete normalized name. */
export async function groupMigratedCqsInstructors(tx: Prisma.TransactionClient, remoteId: string) {
  const row = await tx.submission.findUnique({ where: { jotformSubmissionId: remoteId }, include: { surveyDefinition: { include: { questions: { include: { weight: { select: { factor: true } } } }, site: { select: { organizationId: true } } } }, courseMembership: { include: { application: { include: { course: { include: { primaryDefinition: { select: { programName: true } }, complements: { select: { definitionId: true } } } } } } } } } });
  const definition = row?.surveyDefinition, membership = row?.courseMembership, course = membership?.application.course;
  if (!row || !definition || !membership || !course || !definition.site.organizationId || definition.instrumentKind !== "CQS" || row.isDuplicate || row.reviewExcluded || row.contextRevision !== membership.contextRevision) return;
  const mapping = CqsMappingSchema.safeParse(definition.cqsMapping);
  if (!mapping.success || cqsMappingIssues(mapping.data, definition.questions.map(q => q.externalId)).length) return;
  const allowed = new Set(course.complements.map(item => item.definitionId));
  const issues = courseResponseIssues({ ...course, programName: course.primaryDefinition.programName }, { definitionId: definition.id, siteId: definition.siteId, programName: definition.programName, kind: definition.instrumentKind, moment: row.surveyMoment, excluded: row.reviewExcluded, linkedCourseId: course.id, context: responseGroupingContext(row) }, allowed);
  if (["REVIEWED", "COMPLETED"].includes(course.status)) { const index = issues.indexOf("Revisar escuela"); if (index >= 0) issues.splice(index, 1); }
  if (issues.length) return;
  const result = extractCqsObservations(definition, [{ definition, rawJsonData: row.rawJsonData, moment: row.surveyMoment, excluded: false, contextPending: false }], mapping.data);
  for (const observation of result.observations) for (const item of observation.instructors) {
    const name = item.name.normalize("NFKC").trim().replace(/\s+/g, " ");
    if (name.length > 160) continue;
    const nameKey = name.toLocaleLowerCase("und"), organizationId = definition.site.organizationId;
    const identity = await tx.cqsInstructorIdentity.findUnique({ where: { courseId_nameKey: { courseId: course.id, nameKey } } });
    if (identity) continue;
    const alias = await tx.instructorAlias.findUnique({ where: { organizationId_nameKey: { organizationId, nameKey } }, include: { instructor: true } });
    const existing = alias?.instructor ?? await tx.instructor.findUnique({ where: { organizationId_nameKey: { organizationId, nameKey } } });
    if (existing && !existing.isActive) continue;
    if (existing) {
      const decisions = await tx.auditLog.findMany({ where: { targetType: "Instructor", targetId: { in: [...new Set([existing.id, ...(alias ? [alias.originalInstructorId] : [])])] }, action: { in: ["CQS_INSTRUCTOR_REMOVE", "CQS_INSTRUCTOR_CONFIRM", "CQS_INSTRUCTOR_AUTO_LINK"] }, metadata: { path: ["courseId"], equals: course.id } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { action: true, metadata: true } });
      const latest = decisions.find(item => { const data = item.metadata as { sourceName?: unknown } | null; return typeof data?.sourceName === "string" && data.sourceName.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("und") === nameKey; });
      if (latest?.action === "CQS_INSTRUCTOR_REMOVE") continue;
    }
    const instructor = existing ?? await tx.instructor.create({ data: { organizationId, name, nameKey } });
    await tx.instructorSite.upsert({ where: { instructorId_siteId: { instructorId: instructor.id, siteId: definition.siteId } }, create: { instructorId: instructor.id, siteId: definition.siteId }, update: {} });
    await tx.courseInstructor.upsert({ where: { instructorId_courseId: { instructorId: instructor.id, courseId: course.id } }, create: { instructorId: instructor.id, courseId: course.id, createdBy: "system" }, update: {} });
    await tx.cqsInstructorIdentity.create({ data: { instructorId: instructor.id, courseId: course.id, nameKey, sourceName: name, createdBy: "system" } });
    await tx.auditLog.create({ data: { actorUsername: "Sistema", actorRole: "SYSTEM", action: "CQS_INSTRUCTOR_AUTO_LINK", targetType: "Instructor", targetId: instructor.id, metadata: { courseId: course.id, siteId: definition.siteId, sourceName: name } } });
  }
}
