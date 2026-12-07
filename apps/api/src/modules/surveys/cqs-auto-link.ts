import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { CqsMappingSchema } from "@epi/shared";
import { JotformPayloadSchema } from "./surveys.schema.js";
import { schoolContext } from "./school-context.js";
import { responseGroupingContext } from "./response-context.js";

const normalized = (value: string | null) => value?.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase() ?? "";

/** A CQS response is linked only when its explicit group date identifies one editable course. */
export async function groupMigratedCqsResponse(tx: Prisma.TransactionClient, definitionId: string, remoteId: string) {
  await tx.$queryRaw`SELECT "id" FROM "survey_definitions" WHERE "id" = ${definitionId} FOR UPDATE`;
  const row = await tx.submission.findUnique({ where: { jotformSubmissionId: remoteId }, include: { surveyDefinition: { select: { id: true, siteId: true, instrumentKind: true, programName: true, activityName: true, cqsMapping: true } }, courseMembership: true } });
  const definition = row?.surveyDefinition;
  if (!row || definition?.id !== definitionId || definition.instrumentKind !== "CQS" || !definition.programName || !definition.activityName || row.surveyMoment !== "CQS" || row.courseMembership || row.autoCourseDisabled || row.reviewExcluded || row.isDuplicate || !row.responseFingerprint) return "skipped" as const;
  const mapping = CqsMappingSchema.safeParse(definition.cqsMapping);
  const payload = JotformPayloadSchema.safeParse(row.rawJsonData);
  if (!mapping.success || !payload.success || payload.data.unresolvedAnswers?.length) return "review" as const;
  const groupAnswers = payload.data.answers.filter(answer => answer.questionId === mapping.data.groupQuestion);
  if (groupAnswers.length !== 1) return "review" as const;
  const group = schoolContext(groupAnswers[0]!.value);
  if (!group?.school || !group.extractedDate || group.needsReview) return "review" as const;
  const context = responseGroupingContext(row);
  if (normalized(context.school) !== normalized(group.school) || context.date !== group.extractedDate || normalized(context.activity) !== normalized(definition.activityName)) return "review" as const;
  const candidates = await tx.courseEdition.findMany({
    where: { siteId: definition.siteId, status: { in: ["DRAFT", "REVIEWED"] }, isOpenPublic: false,
      primaryDefinition: { programName: definition.programName },
      applications: { some: { date: group.extractedDate, moment: { in: ["PRE", "POST"] } } } },
    select: { id: true, school: true, activity: true },
  });
  const matching = candidates.filter(course => normalized(course.school) === normalized(group.school) && normalized(course.activity) === normalized(definition.activityName));
  if (matching.length !== 1) return "review" as const;
  const courseId = matching[0]!.id;
  await tx.$queryRaw`SELECT "id" FROM "course_editions" WHERE "id" = ${courseId} FOR UPDATE`;
  const course = await tx.courseEdition.findFirst({ where: { id: courseId, status: { in: ["DRAFT", "REVIEWED"] } }, select: { id: true } });
  if (!course) return "review" as const;
  const claimed = await tx.submission.updateMany({ where: { id: row.id, contextRevision: row.contextRevision, autoCourseDisabled: false, courseMembership: null, reviewExcluded: false }, data: { contextRevision: { increment: 1 } } });
  if (!claimed.count) return "skipped" as const;
  const contextKey = createHash("sha256").update(JSON.stringify([definitionId, group.extractedDate, "CQS"])).digest("hex");
  await tx.courseComplement.upsert({ where: { courseId_definitionId: { courseId, definitionId } }, create: { courseId, definitionId, createdBy: "system" }, update: {} });
  const application = await tx.courseApplication.upsert({ where: { courseId_contextKey: { courseId, contextKey } }, create: { courseId, definitionId, contextKey, date: group.extractedDate, moment: "CQS" }, update: {} });
  await tx.courseMembership.create({ data: { submissionId: row.id, applicationId: application.id, contextRevision: row.contextRevision + 1, createdBy: "system" } });
  await tx.courseEdition.update({ where: { id: courseId }, data: { revision: { increment: 1 } } });
  await tx.auditLog.create({ data: { actorUsername: "Sistema", actorRole: "SYSTEM", action: "COURSE_CQS_AUTO_LINK", targetType: "CourseEdition", targetId: courseId, metadata: { submissionId: row.id, applicationId: application.id } } });
  return "linked" as const;
}
