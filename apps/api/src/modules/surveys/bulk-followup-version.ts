import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { JotformPayloadSchema } from "./surveys.schema.js";
import { expandMatrixAnswers } from "./matrix-answers.js";
import { responseFingerprint } from "./response-context.js";
const fail = (message: string) => Object.assign(new Error(message), { statusCode: 409 });
/** Apply a compatible follow-up version to one course, leaving the published snapshots intact. */
export async function bulkFollowupVersion(courseId: string, sourceId: string, targetId: string, revision: number, userId: string) {
 return prisma.$transaction(async tx => {
  const actor = await tx.user.findUniqueOrThrow({ where: { id: userId } }); if (actor.role !== "SYSTEM_ADMIN") throw fail("No tienes permiso para actualizar versiones");
  const course = await tx.courseEdition.findUniqueOrThrow({ where: { id: courseId }, include: { primaryDefinition: true } });
  const source = await tx.surveyDefinition.findUniqueOrThrow({ where: { id: sourceId }, include: { questions: true } });
  const target = await tx.surveyDefinition.findFirst({ where: { id: targetId, siteId: course.siteId, jotformFormId: source.jotformFormId, instrumentKind: "FOLLOW_UP", configurationVersion: 4, version: { gt: source.version } }, include: { questions: true } });
  const latest = await tx.surveyDefinition.findFirst({ where: { siteId: course.siteId, jotformFormId: source.jotformFormId, instrumentKind: "FOLLOW_UP", configurationVersion: 4 }, orderBy: { version: "desc" }, select: { id: true } });
  if (source.instrumentKind !== "FOLLOW_UP" || !target || latest?.id !== target.id || source.siteId !== course.siteId || source.programName !== target.programName) throw fail("La versión de seguimiento cambió o no es compatible con el curso");
  if (!await tx.courseComplement.findUnique({ where: { courseId_definitionId: { courseId, definitionId: sourceId } } })) throw fail("El seguimiento ya no está vinculado al curso");
  if (await tx.coursePublication.count({ where: { surveyDefinitionIds: { has: sourceId } } })) throw fail("Existe una publicación histórica que requiere revisión individual");
  if (course.status === "COMPLETED" && !await tx.courseEditionPublication.count({ where: { courseId } })) throw fail("El curso completado no tiene una publicación conservada");
  const targetQuestions = new Map(target.questions.map(question => [question.externalId, question]));
  for (const old of source.questions) {
   const next = targetQuestions.get(old.externalId); if (!next) throw fail(`La pregunta «${old.text}» no existe en la nueva versión`);
   if (old.type !== next.type || JSON.stringify(old.options) !== JSON.stringify(next.options) || JSON.stringify((old.sourceContext as { matrix?: unknown } | null)?.matrix ?? null) !== JSON.stringify((next.sourceContext as { matrix?: unknown } | null)?.matrix ?? null) || (["SCHOOL_GROUP", "ACTIVITY", "MOMENT"].includes(old.role) && old.role !== next.role)) throw fail(`Cambió la estructura o identificador de «${old.text}»`);
  }
  const rows = await tx.submission.findMany({ where: { surveyDefinitionId: source.id, courseMembership: { application: { courseId } } }, include: { courseMembership: { include: { application: true } } } });
  if (!rows.length) throw fail("El seguimiento no tiene respuestas vinculadas");
  for (const row of rows) { const raw = JotformPayloadSchema.safeParse(row.rawJsonData); if (!raw.success || raw.data.unresolvedAnswers?.length || expandMatrixAnswers(raw.data.answers, target.questions, raw.data.sourceAnswers).warnings.length) throw fail("Hay respuestas de origen o matriz que requieren revisión"); }
  await tx.$queryRaw`SELECT "id" FROM "survey_definitions" WHERE "id" = ${course.primaryDefinitionId} FOR UPDATE`;
  if (!(await tx.courseEdition.updateMany({ where: { id: courseId, revision, status: course.status }, data: { revision: { increment: 1 }, ...(course.status === "COMPLETED" ? { status: "REVIEWED" } : {}) } })).count) throw fail("El curso cambió; actualízalo individualmente");
  await tx.courseComplement.upsert({ where: { courseId_definitionId: { courseId, definitionId: target.id } }, create: { courseId, definitionId: target.id, createdBy: userId }, update: {} });
  const previous = new Set<string>();
  for (const row of rows) {
   const parsed = JotformPayloadSchema.parse(row.rawJsonData), expanded = expandMatrixAnswers(parsed.answers, target.questions, parsed.sourceAnswers), app = row.courseMembership!.application;
   const contextKey = createHash("sha256").update(JSON.stringify([target.id, app.date, app.moment])).digest("hex");
   const next = await tx.courseApplication.upsert({ where: { courseId_contextKey: { courseId, contextKey } }, create: { courseId, contextKey, definitionId: target.id, date: app.date, moment: app.moment }, update: {} });
   if (next.definitionId !== target.id || next.date !== app.date || next.moment !== app.moment) throw fail("La aplicación de seguimiento no coincide");
   if (!(await tx.submission.updateMany({ where: { id: row.id, surveyDefinitionId: source.id, contextRevision: row.contextRevision }, data: { surveyDefinitionId: target.id, contextRevision: { increment: 1 }, responseFingerprint: responseFingerprint(target.id, expanded.answers), status: "PENDIENTE_CONFIGURACION", processedAt: null, processingError: "Envío guardado. Los resultados se calculan desde la edición en Cursos." } })).count) throw fail("Una respuesta cambió; vuelve a intentar");
   await tx.answer.deleteMany({ where: { submissionId: row.id } }); await tx.aggregatedResult.deleteMany({ where: { submissionId: row.id } });
   const answers = expanded.answers.flatMap(answer => { const q = targetQuestions.get(answer.questionId); return q ? [{ submissionId: row.id, questionId: q.id, value: answer.value === null ? "" : typeof answer.value === "object" ? JSON.stringify(answer.value) : String(answer.value), rawValue: answer.value === null ? Prisma.JsonNull : answer.value }] : []; });
   if (answers.length) await tx.answer.createMany({ data: answers });
   previous.add(app.id); await tx.courseMembership.update({ where: { submissionId: row.id }, data: { applicationId: next.id, contextRevision: row.contextRevision + 1, createdBy: userId } });
  }
  await tx.courseApplication.deleteMany({ where: { id: { in: [...previous] }, memberships: { none: {} } } });
  if (!await tx.submission.count({ where: { surveyDefinitionId: source.id, courseMembership: { application: { courseId } } } })) await tx.courseComplement.deleteMany({ where: { courseId, definitionId: source.id } });
  await tx.auditLog.create({ data: { actorId: actor.id, actorUsername: actor.username, actorRole: actor.role, actorOrganizationId: actor.organizationId, action: "COURSE_FOLLOWUP_VERSION_UPDATE", targetType: "CourseEdition", targetId: courseId, metadata: { sourceDefinitionId: source.id, targetDefinitionId: target.id, responses: rows.length, reopenedPublished: course.status === "COMPLETED" } } });
  return { responses: rows.length };
 }, { isolationLevel: "Serializable", timeout: 60000 });
}
