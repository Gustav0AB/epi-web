import { Prisma } from "@prisma/client";
import { CqsMappingSchema } from "@epi/shared";
import { prisma } from "../../db/prisma.js";
import { JotformPayloadSchema } from "./surveys.schema.js";
import { normalizeJotform, liftIdentifiers } from "./surveys.service.js";
import { expandMatrixAnswers } from "./matrix-answers.js";
import { configuredSchoolContext, schoolGroupingContext } from "./school-context.js";
import { configuredActivityContext } from "./activity-context.js";
import { configuredDemographics, responseFingerprint } from "./response-context.js";
import { resolveSurveyMoment } from "./survey-moment.js";
import { sameJotformAnswers } from "./answer-change-comparison.js";

const review = (message: string) => Object.assign(new Error(message), { statusCode: 409 });

/** Reconcile one existing submission atomically, preserving its assigned course and review overrides. */
export async function bulkRefreshExisting(remote: unknown, formId: string, userId: string, allowedPublishedCourseIds: string[]) {
 const payload = JotformPayloadSchema.parse(liftIdentifiers(normalizeJotform(remote)));
 if (payload.formID !== formId || payload.unresolvedAnswers?.length) throw review("La respuesta de Jotform requiere revisión de origen");
 return prisma.$transaction(async tx => {
  const initial = await tx.submission.findUnique({ where: { jotformSubmissionId: payload.submissionID }, select: { id: true, surveyDefinitionId: true } });
  if (!initial?.surveyDefinitionId) throw review("La respuesta no tiene un instrumento asignado");
  await tx.$queryRaw`SELECT "id" FROM "survey_definitions" WHERE "id" = ${initial.surveyDefinitionId} FOR UPDATE`;
  await tx.$queryRaw`SELECT "id" FROM "submissions" WHERE "id" = ${initial.id} FOR UPDATE`;
  const row = await tx.submission.findUniqueOrThrow({ where: { id: initial.id }, include: { surveyDefinition: { include: { questions: true } }, courseMembership: { include: { application: { include: { course: true } } } } } });
  const definition = row.surveyDefinition; if (!definition || definition.jotformFormId !== formId || definition.id !== initial.surveyDefinitionId) throw review("La versión de la respuesta cambió; intenta de nuevo");
  if (sameJotformAnswers(row.rawJsonData, remote)) return { outcome: "unchanged" as const, courseId: null };
  if (definition.configurationVersion !== 4) throw review("La respuesta usa una configuración anterior que requiere revisión individual");
  if (await tx.coursePublication.count({ where: { surveyDefinitionIds: { has: definition.id } } })) throw review("Existe una publicación histórica que requiere revisión individual");
  const course = row.courseMembership?.application.course;
  const publicationCount = course ? await tx.courseEditionPublication.count({ where: { courseId: course.id } }) : 0;
  if (course && (course.status === "COMPLETED" || publicationCount > 0) && !allowedPublishedCourseIds.includes(course.id) || !course && row.status === "COMPLETADO") return { outcome: "published" as const, courseId: course?.id ?? null };
  if (course?.status === "COMPLETED" && !publicationCount) throw review("El curso completado no tiene una publicación conservada");
  const expanded = expandMatrixAnswers(payload.answers, definition.questions, payload.sourceAnswers);
  if (expanded.warnings.length) throw review(`La respuesta requiere revisión de matriz: ${expanded.warnings.join("; ")}`);
  const mapping = definition.instrumentKind === "CQS" ? CqsMappingSchema.safeParse(definition.cqsMapping) : null;
  const groupQuestions = mapping?.success ? definition.questions.filter(question => question.externalId === mapping.data.groupQuestion).map(question => ({ ...question, role: "SCHOOL_GROUP" })) : [];
  const school = configuredSchoolContext(expanded.answers, groupQuestions.length ? groupQuestions : definition.questions);
  const activity = configuredActivityContext(expanded.answers, definition.questions, mapping?.success ? mapping.data.activityQuestion : undefined);
  const demographics = configuredDemographics(expanded.answers, definition.questions);
  const raw = { ...payload, ...(school !== undefined ? { schoolContext: schoolGroupingContext(school, payload.created_at, null) } : {}), ...(activity !== undefined ? { activityContext: activity } : {}), ...(demographics.gender.configured || demographics.age.configured ? { demographicContext: demographics } : {}) } as Prisma.InputJsonValue;
  const moment = row.reviewMoment ?? (definition.questions.some(question => question.role === "MOMENT") ? resolveSurveyMoment({ ...payload, answers: expanded.answers }, definition.questions) : definition.instrumentKind === "FOLLOW_UP" ? "POST_POST" : definition.instrumentKind === "CQS" ? "CQS" : resolveSurveyMoment({ ...payload, answers: expanded.answers }, definition.questions));
  const byId = new Map(definition.questions.map(question => [question.externalId, question]));
  const answers = expanded.answers.flatMap(answer => { const question = byId.get(answer.questionId); return question ? [{ submissionId: row.id, questionId: question.id, value: answer.value === null ? "" : typeof answer.value === "object" ? JSON.stringify(answer.value) : String(answer.value), rawValue: answer.value === null ? Prisma.JsonNull : answer.value }] : []; });
  if (course) {
   const changed = await tx.courseEdition.updateMany({ where: { id: course.id, revision: course.revision, status: course.status }, data: { revision: { increment: 1 }, ...(course.status === "COMPLETED" ? { status: "REVIEWED" } : {}) } });
   if (!changed.count) throw review("El curso cambió mientras se actualizaba");
  }
  const changed = await tx.submission.updateMany({ where: { id: row.id, surveyDefinitionId: definition.id, contextRevision: row.contextRevision }, data: { rawJsonData: raw, surveyMoment: moment, isPre: moment === "PRE" ? true : moment === "POST" ? false : null, responseFingerprint: responseFingerprint(definition.id, expanded.answers), status: "PENDIENTE_CONFIGURACION", processedAt: null, processingError: "Envío guardado. Los resultados se calculan desde la edición en Cursos.", contextRevision: { increment: 1 } } });
  if (!changed.count) throw review("La respuesta cambió mientras se actualizaba");
  await tx.answer.deleteMany({ where: { submissionId: row.id } }); await tx.aggregatedResult.deleteMany({ where: { submissionId: row.id } });
  if (answers.length) await tx.answer.createMany({ data: answers });
  if (row.courseMembership) await tx.courseMembership.update({ where: { submissionId: row.id }, data: { contextRevision: row.contextRevision + 1 } });
  const actor = await tx.user.findUniqueOrThrow({ where: { id: userId } });
  if (course?.status === "COMPLETED") await tx.auditLog.create({ data: { actorId: actor.id, actorUsername: actor.username, actorRole: actor.role, actorOrganizationId: actor.organizationId, action: "COURSE_BULK_REFRESH", targetType: "CourseEdition", targetId: course.id, metadata: { reopenedPublished: true, formId } } });
  await tx.auditLog.create({ data: { actorId: actor.id, actorUsername: actor.username, actorRole: actor.role, actorOrganizationId: actor.organizationId, action: "INSTRUMENT_RESPONSE_REFRESH", targetType: "Submission", targetId: row.id, metadata: { formId, definitionId: definition.id, courseId: course?.id ?? null, reopenedPublished: course?.status === "COMPLETED" } } });
  return { outcome: "updated" as const, courseId: course?.id ?? null };
 }, { isolationLevel: "Serializable", timeout: 30000 });
}
