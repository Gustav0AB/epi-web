import { dashboardInstructorRanking } from "../instructors/instructors.routes.js";
import { groupMigratedCqsInstructors } from "./cqs-auto-instructors.js";
import { CqsMappingSchema, cqsMappingIssues } from "@epi/shared";
import { JotformPayloadSchema } from "./surveys.schema.js";
import { expandMatrixAnswers } from "./matrix-answers.js";
import { inspectCourseVersion } from "./course-version-compatibility.js";
import { selectCourseResultCategories } from "@epi/shared";
import { addCourseStandardDeviations } from "./course-standard-deviation.js";
import { z } from "zod";
import { complementaryResults } from "./complementary-results.js";
import { aggregatePublishedCourses } from "./published-report-aggregate.js";
import { aggregateSeasonQuality, snapshotSeasonQuality } from "./season-quality.js";
import { aggregateCourseQuestions } from "./course-aggregation.js";
import { courseResultBases, courseResultsAnswers } from "./course-results.js";
import { courseResponseIssues } from "./course-context.js";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { buildCourseReportPreview, courseResponseCoverage, PublishCourseEditionSchema, type CourseReportPublication, CourseExpectationUpdateSchema, CourseReportDraftSchema, SaveCourseReportDraftSchema, type CourseReportDraftDto, AnalysisWeightsSchema, CourseResultsQuerySchema, CourseListQuerySchema, CourseResponseQuerySchema, CreateCourseEditionSchema, CourseInstrumentLinkSchema, CourseMembershipSchema, type CourseResultsDto, type CourseComplementResultsDto, type CourseEditionDto, type CourseEditionDetailDto, type CourseResponseDto } from "@epi/shared";
import { prisma } from "../../db/prisma.js";
import { allowedSiteIds } from "../../shared/site-scope.js";
import { scopeToDefinitionWhere, surveysRepository } from "./surveys.repository.js";
import { schoolCatalog } from "./school-catalog.js";
import { responseFingerprint, responseGroupingContext } from "./response-context.js";

const fail = (message: string, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const normalized = (value: string | null) => value?.trim().replace(/\s+/g, " ").toLowerCase() ?? "";
const responseInclude = { surveyDefinition: { select: { id: true, siteId: true, programName: true, instrumentKind: true, version: true, instrumentName: true, activityName: true } }, courseMembership: { include: { application: true } } } satisfies Prisma.SubmissionInclude;
type ResponseRow = Prisma.SubmissionGetPayload<{ include: typeof responseInclude }>;
type Course = Prisma.CourseEditionGetPayload<{ include: { primaryDefinition: true } }>;
async function access(userId: string) {
  const actor = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const siteIds = await allowedSiteIds({ role: actor.role.toLowerCase(), organizationId: actor.organizationId, siteIds: actor.siteIds });
  return { actor, scope: { siteIds, excludedSurveyDefinitionIds: actor.excludedSurveyDefinitionIds } };
}
function courseWhere(scope: Awaited<ReturnType<typeof access>>["scope"]): Prisma.CourseEditionWhereInput {
  return { primaryDefinition: scopeToDefinitionWhere(scope) ?? {} };
}
const courseDto = (course: Course): CourseEditionDto => ({ id: course.id, siteId: course.siteId, primaryDefinitionId: course.primaryDefinitionId, name: course.name, isOpenPublic: course.isOpenPublic, school: course.isOpenPublic ? "Abierto al público" : course.school, activity: course.activity, expectedParticipants: course.expectedParticipants, expectedParticipantsPre: course.expectedParticipantsPre, expectedParticipantsPost: course.expectedParticipantsPost, revision: course.revision, createdAt: course.createdAt.toISOString() });
async function audit(tx: Prisma.TransactionClient, actor: Awaited<ReturnType<typeof access>>["actor"], action: string, targetId: string, metadata: Prisma.InputJsonValue) {
  await tx.auditLog.create({ data: { actorId: actor.id, actorUsername: actor.username, actorRole: actor.role, actorOrganizationId: actor.organizationId, action, targetType: "CourseEdition", targetId, metadata } });
}
async function readCourse(id: string, scope: Awaited<ReturnType<typeof access>>["scope"], tx: Prisma.TransactionClient = prisma) {
  const course = await tx.courseEdition.findFirst({ where: { id, ...courseWhere(scope) }, include: { primaryDefinition: true } });
  if (!course) throw fail("Curso no disponible en tus sitios autorizados", 404);
  return course;
}
async function lockCourse(course: Course, expectedRevision: number, tx: Prisma.TransactionClient, scope: Awaited<ReturnType<typeof access>>["scope"]) {
  await tx.$queryRaw`SELECT "id" FROM "survey_definitions" WHERE "id" = ${course.primaryDefinitionId} FOR UPDATE`;
  if (course.status === "COMPLETED") throw fail("El curso está completado", 409);
  if (!(await tx.courseEdition.updateMany({ where: { id: course.id, revision: expectedRevision, ...courseWhere(scope) }, data: { revision: { increment: 1 } } })).count) throw fail("El curso cambió; recarga antes de guardar", 409);
}
async function relations(course: Course, tx: Prisma.TransactionClient = prisma) {
  return new Set((await tx.courseComplement.findMany({ where: { courseId: course.id } })).map(item => item.definitionId));
}

function responseDto(course: Course, row: ResponseRow, allowed: Set<string>, duplicates: Set<string> = new Set()): CourseResponseDto {
  const context = responseGroupingContext(row);
  const definition = row.surveyDefinition;
  const membership = row.courseMembership;
  const issues = courseResponseIssues({ ...course, programName: course.primaryDefinition.programName }, { definitionId: row.surveyDefinitionId, siteId: definition?.siteId ?? null, programName: definition?.programName ?? null, kind: definition?.instrumentKind ?? null, moment: row.surveyMoment, excluded: row.reviewExcluded, linkedCourseId: membership?.application.courseId ?? null, context }, allowed);
  const drift = membership?.application.courseId === course.id && (membership.application.date !== context.date || membership.application.moment !== row.surveyMoment || membership.application.definitionId !== row.surveyDefinitionId);
  if (["REVIEWED", "COMPLETED"].includes(course.status) && membership?.application.courseId === course.id) {
    const schoolIssue = issues.indexOf("Revisar escuela");
    if (schoolIssue >= 0) issues.splice(schoolIssue, 1);
  }
  if (drift) issues.push("El contexto cambió después de vincular; confirma de nuevo");
  return { id: row.id, remoteId: row.jotformSubmissionId, definitionId: row.surveyDefinitionId!, instrument: definition?.instrumentName || "Instrumento sin nombre", instrumentKind: definition?.instrumentKind ?? null, version: definition?.version ?? 0, contextRevision: row.contextRevision, context, moment: row.surveyMoment, status: row.status, reviewExcluded: row.reviewExcluded, possibleDuplicate: row.isDuplicate || duplicates.has(row.responseFingerprint ?? ""), receivedAt: row.receivedAt.toISOString(), linkedCourseId: membership?.application.courseId ?? null, issues, canLink: issues.filter(issue => !issue.startsWith("El contexto cambió")).length === 0 && (!membership || !!drift) };
}
export async function listCourseEditions(input: unknown, userId: string) {
  const query = CourseListQuerySchema.parse(input); const { scope } = await access(userId);
  const yearFrom = query.year ? `${query.year}-01-01` : undefined;
  const yearTo = query.year ? `${query.year}-12-31` : undefined;
  const from = [yearFrom, query.from].filter((value): value is string => !!value).sort().at(-1);
  const to = [yearTo, query.to].filter((value): value is string => !!value).sort()[0];
  const submission: Prisma.SubmissionWhereInput = {
    reviewExcluded: false, surveyDefinition: scopeToDefinitionWhere(scope) ?? {},
    ...(query.submittedOn ? { rawJsonData: { path: ["created_at"], string_starts_with: query.submittedOn } } : {}),
  };
  const applications: Prisma.CourseApplicationWhereInput = {
    moment: { in: ["PRE", "POST"] }, definition: { AND: [scopeToDefinitionWhere(scope) ?? {}, { instrumentKind: "LEARNING" }] },
    ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
    memberships: { some: { submission } },
  };
  const where: Prisma.CourseEditionWhereInput = {
    ...courseWhere(scope), ...(query.status ? { status: query.status } : {}), ...(query.siteId ? { siteId: query.siteId } : {}),
    ...(query.courseType ? { isOpenPublic: query.courseType === "PUBLIC" } : {}),
    ...(query.school ? { school: { contains: query.school, mode: "insensitive" } } : {}),
    ...(query.activity ? { activity: { contains: query.activity, mode: "insensitive" } } : {}),
    ...(from || to || query.submittedOn || query.moment ? { OR: [
      { applications: { some: applications } },
      ...(!query.from && !query.to && !query.submittedOn && !query.moment && yearFrom && yearTo
        ? [{ applications: { none: { memberships: { some: {} } } }, createdAt: { gte: new Date(yearFrom), lt: new Date(Date.parse(yearTo) + 86400000) } }] : []),
    ] } : {}),
  };
  // shortcut: sort compact application summaries in memory; use indexed course dates if the annual catalog grows.
  const found = await prisma.courseEdition.findMany({ where, include: {
    primaryDefinition: true, site: { select: { name: true } },
    applications: { where: applications, select: { date: true, moment: true, _count: { select: { memberships: { where: { submission } } } } } },
  } });
  const rows = found.map(course => {
    const preResponses = course.applications.filter(app => app.moment === "PRE").reduce((n, app) => n + app._count.memberships, 0);
    const postResponses = course.applications.filter(app => app.moment === "POST").reduce((n, app) => n + app._count.memberships, 0);
    return { ...courseDto(course), siteName: course.site.name, applicationDate: course.applications.map(app => app.date).sort().at(-1) ?? null, preResponses, postResponses };
  }).filter(course => (!query.moment || query.moment === "POST" || course.preResponses > 0) && (!query.moment || query.moment === "PRE" || course.postResponses > 0))
    .sort((a, b) => (b.applicationDate ?? "").localeCompare(a.applicationDate ?? "") || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
  return { rows: rows.slice((query.page - 1) * 25, query.page * 25), page: query.page, total: rows.length, totalPages: Math.ceil(rows.length / 25) };
}
export async function createCourseEdition(input: unknown, userId: string) {
  const data = CreateCourseEditionSchema.parse(input); const { actor, scope } = await access(userId);
  const definition = await prisma.surveyDefinition.findFirst({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { id: data.primaryDefinitionId, siteId: data.siteId, instrumentKind: "LEARNING" }] }, include: { site: true } });
  if (!definition || definition.siteId !== data.siteId || !definition.site.isActive) throw fail("Selecciona una evaluación de aprendizaje de un sitio activo autorizado");
  const catalog = schoolCatalog(await surveysRepository.schoolCatalogRows({ ...scope, siteIds: [data.siteId] }));
  if (!catalog.schools.some(item => item.siteId === data.siteId && normalized(item.name) === normalized(data.school))) throw fail("La escuela debe provenir de respuestas recibidas o confirmadas");
  return prisma.$transaction(async tx => {
    const course = await tx.courseEdition.create({ data: { ...data, expectedParticipants: data.expectedParticipants ?? null, expectedParticipantsPre: data.expectedParticipantsPre === undefined ? data.expectedParticipants ?? null : data.expectedParticipantsPre, expectedParticipantsPost: data.expectedParticipantsPost === undefined ? data.expectedParticipants ?? null : data.expectedParticipantsPost, createdBy: actor.id }, include: { primaryDefinition: true } });
    await audit(tx, actor, "COURSE_EDITION_CREATE", course.id, { name: course.name, siteId: course.siteId, primaryDefinitionId: course.primaryDefinitionId, school: course.school, activity: course.activity, expectedParticipants: course.expectedParticipants, expectedParticipantsPre: course.expectedParticipantsPre, expectedParticipantsPost: course.expectedParticipantsPost });
    return courseDto(course);
  });
}
export async function setCourseExpectedParticipants(id: string, input: unknown, userId: string) {
  const data = CourseExpectationUpdateSchema.parse(input); const { actor, scope } = await access(userId);
  return prisma.$transaction(async tx => {
    const course = await readCourse(id, scope, tx); await lockCourse(course, data.expectedRevision, tx, scope);
    await tx.courseEdition.update({ where: { id }, data: { expectedParticipantsPre: data.expectedParticipantsPre, expectedParticipantsPost: data.expectedParticipantsPost } });
    await audit(tx, actor, "COURSE_EXPECTED_PARTICIPANTS_SAVE", id, { previous: { pre: course.expectedParticipantsPre, post: course.expectedParticipantsPost }, expectedParticipantsPre: data.expectedParticipantsPre, expectedParticipantsPost: data.expectedParticipantsPost, revision: data.expectedRevision + 1 });
    return { saved: true, revision: data.expectedRevision + 1 };
  });
}
export async function setCourseTotalParticipants(id: string, input: unknown, userId: string) {
  const data = z.object({ expectedRevision: z.number().int().min(0), participants: z.number().int().min(1).max(2147483647) }).strict().parse(input);
  const { actor, scope } = await access(userId);
  return prisma.$transaction(async tx => {
    const course = await readCourse(id, scope, tx);
    await lockCourse(course, data.expectedRevision, tx, scope);
    await tx.courseEdition.update({ where: { id }, data: { expectedParticipants: data.participants, expectedParticipantsPre: data.participants, expectedParticipantsPost: data.participants } });
    await audit(tx, actor, "COURSE_TOTAL_PARTICIPANTS_SAVE", id, { previous: { total: course.expectedParticipants, pre: course.expectedParticipantsPre, post: course.expectedParticipantsPost }, participants: data.participants, revision: data.expectedRevision + 1 });
    return { saved: true, revision: data.expectedRevision + 1 };
  });
}
export async function setCourseMainSchool(id: string, input: unknown, userId: string) {
  const data = z.object({ expectedRevision: z.number().int().nonnegative(), school: z.string().trim().max(200), isOpenPublic: z.boolean().default(false) }).strict().parse(input);
  const { actor, scope } = await access(userId);
  return prisma.$transaction(async tx => {
    const course = await readCourse(id, scope, tx);
    if (course.status !== "REVIEWED") throw fail("Solo se puede corregir la identidad de un curso revisado", 409);
    await lockCourse(course, data.expectedRevision, tx, scope);
    const rows = await tx.submission.findMany({ where: { surveyDefinitionId: course.primaryDefinitionId, reviewExcluded: false, courseMembership: { application: { courseId: id } } }, include: responseInclude });
    const school = rows.map(row => responseGroupingContext(row).school).find(value => value && normalized(value) === normalized(data.school));
    if (!data.isOpenPublic && !school) throw fail("Selecciona una escuela detectada en las respuestas del curso");
    if (data.isOpenPublic && data.school) throw fail("Un curso abierto al público no tiene escuela principal");
    await tx.courseEdition.update({ where: { id }, data: { school: data.isOpenPublic ? "" : school!, isOpenPublic: data.isOpenPublic } });
    await audit(tx, actor, "COURSE_MAIN_SCHOOL_CHANGE", id, { previous: { school: course.school, isOpenPublic: course.isOpenPublic }, current: { school: data.isOpenPublic ? "" : school!, isOpenPublic: data.isOpenPublic }, revision: data.expectedRevision + 1 });
    return { saved: true, revision: data.expectedRevision + 1 };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
export async function courseResponseCandidates(id: string, input: unknown, userId: string) {
  const query = CourseResponseQuerySchema.parse(input); const { scope } = await access(userId); const course = await readCourse(id, scope);
  const where: Prisma.SubmissionWhereInput = { ...(query.linked ? {courseMembership:{application:{courseId:id}}} : {}), surveyDefinition: { AND: [scopeToDefinitionWhere(scope) ?? {}, { siteId: course.siteId, programName: course.primaryDefinition.programName }, ...(query.definitionId ? [{ id: query.definitionId }] : [])] }, ...(query.from || query.to ? { receivedAt: { ...(query.from ? { gte: new Date(`${query.from}T00:00:00Z`) } : {}), ...(query.to ? { lt: new Date(new Date(`${query.to}T00:00:00Z`).getTime() + 86400000) } : {}) } } : {}) };
  const [total, rows, allowed] = await Promise.all([prisma.submission.count({ where }), prisma.submission.findMany({ where, include: responseInclude, orderBy: [{ receivedAt: "desc" }, { id: "asc" }], take: 50, skip: (query.page - 1) * 50 }), relations(course)]);
  const duplicates = await possibleDuplicates(rows, scope);
  return { rows: rows.map(row => responseDto(course, row, allowed, duplicates)), page: query.page, total, totalPages: Math.ceil(total / 50) };
}
export async function courseEditionDetail(id: string, page: number, userId: string): Promise<CourseEditionDetailDto> {
  const { scope } = await access(userId); const course = await readCourse(id, scope); const allowed = await relations(course);
  const where: Prisma.SubmissionWhereInput = { courseMembership: { application: { courseId: id } }, surveyDefinition: scopeToDefinitionWhere(scope) ?? {} };
  const [totalResponses, rows, applications, definitions] = await Promise.all([
    prisma.submission.count({ where }),
    prisma.submission.findMany({ where, include: responseInclude, orderBy: [{ receivedAt: "desc" }, { id: "asc" }], take: 50, skip: (page - 1) * 50 }),
    prisma.courseApplication.findMany({ where: { courseId: id, definition: scopeToDefinitionWhere(scope) ?? {}, memberships: { some: {} } }, include: { definition: { select: { instrumentName: true, version: true } }, memberships: { include: { submission: { include: responseInclude } } } }, orderBy: [{ date: "asc" }, { id: "asc" }] }),
    prisma.surveyDefinition.findMany({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { siteId: course.siteId, OR: [{ instrumentKind: "CQS" }, { instrumentKind: "FOLLOW_UP", programName: course.primaryDefinition.programName }] }] }, orderBy: [{ instrumentName: "asc" }, { version: "desc" }] }),
  ]);
  const duplicates = await possibleDuplicates(rows, scope);
  return { ...courseDto(course), totalResponses, responsePage: page, responsePages: Math.ceil(totalResponses / 50), responses: rows.map(row => responseDto(course, row, allowed, duplicates)),
    applications: applications.map(application => { const values = application.memberships.map(item => responseDto(course, item.submission, allowed)); return { id: application.id, definitionId: application.definitionId, instrument: application.definition.instrumentName || "Instrumento", version: application.definition.version, date: application.date, moment: application.moment, responseCount: values.length, validContextCount: values.filter(item => !item.issues.length).length, excludedCount: values.filter(item => item.reviewExcluded).length, reviewCount: values.filter(item => item.issues.some(issue => issue !== "Respuesta excluida")).length }; }),
    instruments: definitions.map(definition => ({ id: definition.id, title: definition.instrumentName || "Instrumento", version: definition.version, kind: definition.instrumentKind, linked: allowed.has(definition.id) })),
  };
}
type PendingCqsGroup = { id: string; definitionId: string; instrument: string; group: string; date: string; activity: string | null; sourceCourseId: string | null; sourceCourse: string | null; instructors: string[]; dataIssues: string[]; responses: { id: string; revision: number; remoteId: string }[] };
async function cqsGroups(course: Course, scope: Awaited<ReturnType<typeof access>>["scope"], tx: Prisma.TransactionClient, linked: boolean): Promise<PendingCqsGroup[]> {
  const membership: Prisma.SubmissionWhereInput = linked ? { courseMembership: { application: { courseId: course.id } } } : { OR: [
    { courseMembership: null },
    { courseMembership: { application: { course: { id: { not: course.id }, status: "DRAFT", ...courseWhere(scope) } } } },
  ] };
  const rows = await tx.submission.findMany({ where: { ...membership, surveyMoment: "CQS", ...(linked ? {} : { reviewExcluded: false, isDuplicate: false }), surveyDefinition: { AND: [scopeToDefinitionWhere(scope) ?? {}, { siteId: course.siteId, instrumentKind: "CQS" }] } }, include: { surveyDefinition: { select: { id: true, instrumentName: true, cqsMapping: true, activityName: true } }, courseMembership: { include: { application: { include: { course: { select: { id: true, name: true } } } } } } }, orderBy: [{ receivedAt: "desc" }, { id: "asc" }] });
  const groups = new Map<string, PendingCqsGroup>();
  for (const row of rows) {
    const definition = row.surveyDefinition; if (!definition) continue;
    const original = responseGroupingContext({ ...row, reviewSchool: null });
    const context = responseGroupingContext(row); const date = row.courseMembership?.application.date ?? context.date ?? row.receivedAt.toISOString().slice(0, 10);
    const school = original.school ?? context.school ?? ""; const groupKey = school ? normalized(school) : `sin-grupo:${row.id}`;
    const source = row.courseMembership?.application.course ?? null;
    const id = createHash("sha256").update(JSON.stringify([definition.id, date, groupKey, source?.id ?? null])).digest("hex");
    const group = groups.get(id) ?? { id, definitionId: definition.id, instrument: definition.instrumentName || "CQS", group: school || "Sin identificar", date, activity: context.activity, sourceCourseId: source?.id ?? null, sourceCourse: source?.name ?? null, instructors: [], dataIssues: [], responses: [] };
    group.responses.push({ id: row.id, revision: row.contextRevision, remoteId: row.jotformSubmissionId });
    const mapping = CqsMappingSchema.safeParse(definition.cqsMapping), payload = JotformPayloadSchema.safeParse(row.rawJsonData);
    if (!mapping.success && !group.dataIssues.includes("mapping_missing")) group.dataIssues.push("mapping_missing");
    if ((!payload.success || (payload.data.unresolvedAnswers?.length ?? 0) > 0) && !group.dataIssues.includes("unresolved_answers")) group.dataIssues.push("unresolved_answers");
    if (mapping.success && payload.success) for (const instructor of mapping.data.instructors) {
      const answers = payload.data.answers.filter(answer => answer.questionId === instructor.nameQuestion);
      const name = answers.length === 1 && typeof answers[0]?.value === "string" ? answers[0].value.trim().replace(/\s+/g, " ") : "";
      if (name && !group.instructors.some(existing => normalized(existing) === normalized(name))) group.instructors.push(name);
    }
    groups.set(id, group);
  }
  return [...groups.values()];
}
const cqsGroupSignature = (responses: PendingCqsGroup["responses"]) => createHash("sha256").update(JSON.stringify(responses.map(row => [row.id, row.revision]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))))).digest("hex");
const cqsGroupDto = ({ responses, ...group }: PendingCqsGroup) => ({ ...group, count: responses.length, signature: cqsGroupSignature(responses) });
const selectedCqsGroup = z.object({ groupId: z.string().regex(/^[a-f0-9]{64}$/), signature: z.string().regex(/^[a-f0-9]{64}$/), expectedCount: z.number().int().positive().max(5000) }).strict();
const selectedCqsGroups = z.array(selectedCqsGroup).min(1).max(100).refine(groups => new Set(groups.map(group => group.groupId)).size === groups.length, "No repitas grupos").refine(groups => groups.reduce((sum, group) => sum + group.expectedCount, 0) <= 5000, "Máximo 5,000 respuestas por selección");
async function cqsCourseContext(course: Course, tx: Prisma.TransactionClient) {
  const [rows, confirmation] = await Promise.all([
    tx.submission.findMany({ where: { surveyDefinitionId: course.primaryDefinitionId, courseMembership: { application: { courseId: course.id } } }, include: { surveyDefinition: { select: { activityName: true } } } }),
    tx.auditLog.findFirst({ where: { targetId: course.id, targetType: "CourseEdition", action: "COURSE_CONFIRM" }, orderBy: { createdAt: "desc" }, select: { metadata: true } }),
  ]);
  const schools = new Set<string>(); const dates = new Set<string>();
  for (const row of rows) { const context = responseGroupingContext({ ...row, reviewSchool: null }); if (context.school) schools.add(normalized(context.school)); if (context.date) dates.add(context.date); }
  if (course.school) schools.add(normalized(course.school));
  const applications = await tx.courseApplication.findMany({ where: { courseId: course.id, definitionId: course.primaryDefinitionId }, select: { date: true } });
  applications.forEach(item => dates.add(item.date));
  const metadata = confirmation?.metadata as { manuallyGrouped?: boolean } | null;
  return { manuallyGrouped: metadata?.manuallyGrouped === true || (metadata?.manuallyGrouped === undefined && schools.size > 1), schools, dates };
}
function cqsMatchIssues(group: PendingCqsGroup, course: Course, context: Awaited<ReturnType<typeof cqsCourseContext>>) {
  const issues: string[] = [...group.dataIssues];
  if (!group.group || group.group === "Sin identificar") issues.push("school_missing");
  else if (context.schools.size && !context.schools.has(normalized(group.group))) issues.push("school_mismatch");
  if (group.activity && course.activity && normalized(group.activity) !== normalized(course.activity)) issues.push("activity_mismatch");
  if (context.dates.size && !context.dates.has(group.date)) issues.push("date_mismatch");
  return issues;
}
export async function pendingCourseCqs(id: string, userId: string) {
  const { scope } = await access(userId); const course = await readCourse(id, scope);
  const [groups, linked, instruments, allowed, context] = await Promise.all([cqsGroups(course, scope, prisma, false), cqsGroups(course, scope, prisma, true), prisma.surveyDefinition.findMany({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { siteId: course.siteId, instrumentKind: "CQS" }] }, select: { id: true, instrumentName: true, version: true, programName: true }, orderBy: [{ instrumentName: "asc" }, { version: "desc" }] }), relations(course), cqsCourseContext(course, prisma)]);
  return { revision: course.revision, manuallyGrouped: context.manuallyGrouped, groups: groups.map(group => ({ ...cqsGroupDto(group), matchIssues: cqsMatchIssues(group, course, context), recommended: cqsMatchIssues(group, course, context).length === 0 && context.schools.size > 0 && context.dates.size > 0 })), linkedGroups: linked.map(cqsGroupDto), instruments: instruments.map(item => ({ id: item.id, title: item.instrumentName || "CQS", version: item.version, program: item.programName, linked: allowed.has(item.id) })) };
}
export async function attachPendingCourseCqs(id: string, input: unknown, userId: string) {
  const data = z.union([
    selectedCqsGroup.extend({ expectedRevision: z.number().int().nonnegative() }).strict().transform(({ expectedRevision, ...group }) => ({ expectedRevision, groups: [group] })),
    z.object({ expectedRevision: z.number().int().nonnegative(), groups: selectedCqsGroups }).strict(),
  ]).parse(input);
  const { actor, scope } = await access(userId);
  return prisma.$transaction(async tx => {
    const course = await readCourse(id, scope, tx); await lockCourse(course, data.expectedRevision, tx, scope);
    const [pending, linked, context] = await Promise.all([cqsGroups(course, scope, tx, false), cqsGroups(course, scope, tx, true), cqsCourseContext(course, tx)]);
    if (!context.manuallyGrouped && linked.length + data.groups.length > 1) throw fail("Este curso admite un solo grupo CQS. Desvincula el grupo actual antes de agregar otro.", 409);
    const groups = data.groups.map(selected => {
      const group = pending.find(item => item.id === selected.groupId);
      if (!group || group.responses.length !== selected.expectedCount || cqsGroupSignature(group.responses) !== selected.signature) throw fail("Las respuestas cambiaron; recarga la lista antes de confirmar", 409);
      return group;
    });
    const responseIds = groups.flatMap(group => group.responses.map(row => row.id));
    if (new Set(responseIds).size !== responseIds.length) throw fail("Una respuesta aparece en más de un grupo", 409);
    for (const sourceId of [...new Set(groups.flatMap(group => group.sourceCourseId ? [group.sourceCourseId] : []))].sort()) {
      const updated = await tx.courseEdition.updateMany({ where: { id: sourceId, status: "DRAFT", ...courseWhere(scope) }, data: { revision: { increment: 1 } } });
      if (!updated.count) throw fail("El curso de origen ya no está disponible; recarga antes de confirmar", 409);
    }
    for (const group of groups) {
      const key = { courseId: id, definitionId: group.definitionId };
      await tx.courseComplement.upsert({ where: { courseId_definitionId: key }, create: { ...key, createdBy: actor.id }, update: {} });
      const contextKey = createHash("sha256").update(JSON.stringify([group.definitionId, group.date, "CQS"])).digest("hex");
      const application = await tx.courseApplication.upsert({ where: { courseId_contextKey: { courseId: id, contextKey } }, create: { courseId: id, definitionId: group.definitionId, contextKey, date: group.date, moment: "CQS" }, update: {} });
      for (const row of group.responses) {
        const updated = await tx.submission.updateMany({ where: { id: row.id, contextRevision: row.revision, ...(group.sourceCourseId ? { courseMembership: { application: { courseId: group.sourceCourseId, course: { status: "DRAFT", ...courseWhere(scope) } } } } : { courseMembership: null }), reviewExcluded: false, isDuplicate: false }, data: { contextRevision: { increment: 1 }, reviewSchool: course.school || null, reviewActivity: course.activity, reviewDate: group.date, reviewedBy: actor.id, reviewedAt: new Date() } });
        if (!updated.count) throw fail("Una respuesta cambió o ya fue asignada; recarga antes de confirmar", 409);
        if (group.sourceCourseId) await tx.courseMembership.delete({ where: { submissionId: row.id } });
        await tx.courseMembership.create({ data: { submissionId: row.id, applicationId: application.id, contextRevision: row.revision + 1, createdBy: actor.id } });
        await groupMigratedCqsInstructors(tx, row.remoteId);
      }
      if (group.sourceCourseId && !(await tx.courseMembership.count({ where: { application: { courseId: group.sourceCourseId, definitionId: group.definitionId } } }))) await tx.courseComplement.deleteMany({ where: { courseId: group.sourceCourseId, definitionId: group.definitionId } });
      await audit(tx, actor, "COURSE_CQS_GROUP_LINK", id, { definitionId: group.definitionId, originalGroup: group.group, sourceCourseId: group.sourceCourseId, date: group.date, responseIds: group.responses.map(row => row.id), revision: data.expectedRevision + 1 });
    }
    return { saved: true, count: responseIds.length, revision: data.expectedRevision + 1 };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60000 });
}
export async function unlinkCourseCqs(id: string, input: unknown, userId: string) {
  const data = z.object({ expectedRevision: z.number().int().nonnegative(), groups: selectedCqsGroups }).strict().parse(input);
  const { actor, scope } = await access(userId);
  return prisma.$transaction(async tx => {
    const course = await readCourse(id, scope, tx); await lockCourse(course, data.expectedRevision, tx, scope);
    const linked = await cqsGroups(course, scope, tx, true);
    const groups = data.groups.map(selected => { const group = linked.find(item => item.id === selected.groupId); if (!group || group.responses.length !== selected.expectedCount || cqsGroupSignature(group.responses) !== selected.signature) throw fail("Las respuestas cambiaron; recarga la lista antes de confirmar", 409); return group; });
    for (const group of groups) {
      for (const row of group.responses) {
        const updated = await tx.submission.updateMany({ where: { id: row.id, contextRevision: row.revision, courseMembership: { application: { courseId: id } } }, data: { contextRevision: { increment: 1 }, autoCourseDisabled: true } });
        if (!updated.count) throw fail("Una respuesta cambió; recarga antes de confirmar", 409);
        await tx.courseMembership.delete({ where: { submissionId: row.id } });
      }
      if (!(await tx.courseMembership.count({ where: { application: { courseId: id, definitionId: group.definitionId } } }))) await tx.courseComplement.deleteMany({ where: { courseId: id, definitionId: group.definitionId } });
      await audit(tx, actor, "COURSE_CQS_GROUP_UNLINK", id, { definitionId: group.definitionId, originalGroup: group.group, date: group.date, responseIds: group.responses.map(row => row.id), revision: data.expectedRevision + 1 });
    }
    return { saved: true, count: groups.reduce((n, group) => n + group.responses.length, 0), revision: data.expectedRevision + 1 };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60000 });
}
export async function setCourseInstrument(id: string, input: unknown, userId: string) {
  const data = CourseInstrumentLinkSchema.parse(input); const { actor, scope } = await access(userId);
  return prisma.$transaction(async tx => {
    const course = await readCourse(id, scope, tx); await lockCourse(course, data.expectedRevision, tx, scope);
    const definition = await tx.surveyDefinition.findFirst({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { id: data.definitionId, siteId: course.siteId, ...(data.linked ? { programName: course.primaryDefinition.programName, instrumentKind: { in: ["CQS", "FOLLOW_UP"] } } : { OR: [{ instrumentKind: "CQS" }, { instrumentKind: "FOLLOW_UP", programName: course.primaryDefinition.programName }] }) }] } });
    if (!definition) throw fail("Instrumento complementario no disponible en el sitio/programa del curso", 404);
    const key = { courseId: course.id, definitionId: definition.id };
    if (data.linked) await tx.courseComplement.upsert({ where: { courseId_definitionId: key }, create: { ...key, createdBy: actor.id }, update: {} });
    else {
      if (await tx.courseMembership.count({ where: { application: key } })) throw fail("Desvincula primero los grupos de respuestas de este instrumento", 409);
      await tx.courseComplement.deleteMany({ where: key });
    }
    await audit(tx, actor, "COURSE_INSTRUMENT_LINK", id, { ...key, linked: data.linked, revision: data.expectedRevision + 1 });
    return { saved: true, revision: data.expectedRevision + 1 };
  });
}
export async function setCourseMembership(id: string, input: unknown, userId: string) {
  const data = CourseMembershipSchema.parse(input); const { actor, scope } = await access(userId);
  return prisma.$transaction(async tx => {
    const course = await readCourse(id, scope, tx); await lockCourse(course, data.expectedRevision, tx, scope); const allowed = await relations(course, tx);
    for (const selected of [...data.responses].sort((a, b) => a.id.localeCompare(b.id))) {
      const where = { id: selected.id, contextRevision: selected.contextRevision, surveyDefinition: { AND: [scopeToDefinitionWhere(scope) ?? {}, { siteId: course.siteId }] } };
      if (!(await tx.submission.updateMany({ where, data: { contextRevision: { increment: 1 } } })).count) throw fail("Una respuesta cambió o ya no está disponible; recarga antes de confirmar", 409);
      const row = await tx.submission.findUniqueOrThrow({ where: { id: selected.id }, include: responseInclude });
      const value = responseDto(course, row, allowed);
      if (!data.linked) {
        if (row.courseMembership?.application.courseId !== id) throw fail("La respuesta no pertenece a este curso", 409);
        await tx.courseMembership.delete({ where: { submissionId: row.id } });
        await tx.submission.update({ where: { id: row.id }, data: { autoCourseDisabled: true } });
        continue;
      }
      const blocking = value.issues.filter(issue => !issue.startsWith("El contexto cambió"));
      if (blocking.length) throw fail(`${value.remoteId}: ${blocking.join("; ")}`, 409);
      const contextKey = createHash("sha256").update(JSON.stringify([row.surveyDefinitionId, value.context.date, row.surveyMoment])).digest("hex");
      const application = await tx.courseApplication.upsert({ where: { courseId_contextKey: { courseId: id, contextKey } }, create: { courseId: id, contextKey, definitionId: row.surveyDefinitionId!, date: value.context.date!, moment: row.surveyMoment }, update: {} });
      await tx.courseMembership.upsert({ where: { submissionId: row.id }, create: { submissionId: row.id, applicationId: application.id, contextRevision: row.contextRevision, createdBy: actor.id }, update: { applicationId: application.id, contextRevision: row.contextRevision, createdBy: actor.id } });
      if (row.surveyDefinition?.instrumentKind === "CQS") await groupMigratedCqsInstructors(tx, row.jotformSubmissionId);
    }
    await audit(tx, actor, "COURSE_RESPONSES_LINK", id, { linked: data.linked, responseIds: data.responses.map(item => item.id), revision: data.expectedRevision + 1 });
    return { saved: true, revision: data.expectedRevision + 1 };
  }, { timeout: 15000 });
}

// Called in the same transaction as the import checkpoint.
export async function groupMigratedCourseResponse(tx: Prisma.TransactionClient, definitionId: string, remoteId: string) {
  await tx.$queryRaw`SELECT "id" FROM "survey_definitions" WHERE "id" = ${definitionId} FOR UPDATE`;
  const row = await tx.submission.findUnique({ where: { jotformSubmissionId: remoteId }, include: responseInclude });
  const definition = row?.surveyDefinition;
  if (!row || definition?.id !== definitionId || definition.instrumentKind !== "LEARNING" || !definition.siteId ||
      row.courseMembership || row.autoCourseDisabled || row.reviewExcluded || row.isDuplicate || !row.responseFingerprint ||
      (row.surveyMoment !== "PRE" && row.surveyMoment !== "POST")) return;
  const unresolved = (row.rawJsonData as Prisma.JsonObject | null)?.unresolvedAnswers;
  if (Array.isArray(unresolved) && unresolved.length) return;
  const { school, activity, date } = responseGroupingContext(row);
  if (!activity || !date || (school?.length ?? 0) > 200 || activity.length > 200) return;
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + (row.surveyMoment === "PRE" ? 5 : -5));
  const boundary = shifted.toISOString().slice(0, 10);
  const matching = await tx.courseEdition.findMany({
    where: { status: { in: ["DRAFT", "REVIEWED"] }, primaryDefinitionId: definitionId, siteId: definition.siteId, applications: { some: { definitionId,
      OR: [{ date }, { moment: row.surveyMoment === "PRE" ? "POST" : "PRE",
        date: { gte: row.surveyMoment === "PRE" ? date : boundary, lte: row.surveyMoment === "PRE" ? boundary : date } }],
    } } },
    select: { id: true, school: true, activity: true, status: true, applications: { select: { date: true } } },
  });
  const sameEdition = matching.filter(course => normalized(course.activity) === normalized(activity) &&
    (course.status === "REVIEWED" ? course.applications.some(application => application.date === date) : !!school && normalized(course.school) === normalized(school)));
  if (!sameEdition.length && !school) return;
  if (sameEdition.length > 1) return;
  const updated = await tx.submission.updateMany({
    where: { id: row.id, contextRevision: row.contextRevision, autoCourseDisabled: false, courseMembership: null },
    data: { contextRevision: { increment: 1 } },
  });
  if (!updated.count) return;
  const course = sameEdition[0] ?? await tx.courseEdition.create({
    data: { primaryDefinitionId: definitionId, siteId: definition.siteId, name: `${activity} · ${school} · ${date}`.slice(0, 200), school: school!, activity, createdBy: "system" },
  });
  const contextKey = createHash("sha256").update(JSON.stringify([definitionId, date, row.surveyMoment])).digest("hex");
  const application = await tx.courseApplication.upsert({
    where: { courseId_contextKey: { courseId: course.id, contextKey } },
    create: { courseId: course.id, definitionId, contextKey, date, moment: row.surveyMoment }, update: {},
  });
  await tx.courseMembership.create({ data: { submissionId: row.id, applicationId: application.id, contextRevision: row.contextRevision + 1, createdBy: "system" } });
  await tx.courseEdition.update({ where: { id: course.id }, data: { revision: { increment: 1 } } });
  await tx.auditLog.create({ data: { actorUsername: "Sistema", actorRole: "SYSTEM", action: "COURSE_AUTO_LINK", targetType: "CourseEdition", targetId: course.id, metadata: { submissionId: row.id, applicationId: application.id, created: sameEdition.length === 0 } } });
}

async function possibleDuplicates(rows: ResponseRow[], scope: Awaited<ReturnType<typeof access>>["scope"]) {
  const fingerprints = [...new Set(rows.flatMap(row => row.responseFingerprint ? [row.responseFingerprint] : []))];
  if (!fingerprints.length) return new Set<string>();
  const matches = await prisma.submission.groupBy({ by: ["responseFingerprint"], where: { responseFingerprint: { in: fingerprints }, surveyDefinition: scopeToDefinitionWhere(scope) ?? {} }, _count: { _all: true } });
  return new Set(matches.filter(row => row._count._all > 1).map(row => row.responseFingerprint!));
}
export async function courseOptions(userId: string) {
  const { scope } = await access(userId);
  const [sites, definitions, schools] = await Promise.all([
    prisma.site.findMany({ where: scope.siteIds ? { id: { in: scope.siteIds } } : {}, select: { id: true, name: true, isActive: true }, orderBy: { name: "asc" } }),
    prisma.surveyDefinition.findMany({ where: scopeToDefinitionWhere(scope) ?? {}, select: { id: true, siteId: true, instrumentName: true, instrumentKind: true, version: true, programName: true, jotformFormId: true }, orderBy: [{ instrumentName: "asc" }, { version: "desc" }] }),
    surveysRepository.schoolCatalogRows(scope),
  ]);
  return { sites, definitions: definitions.map(item => ({ id: item.id, siteId: item.siteId, title: item.instrumentName || item.jotformFormId, kind: item.instrumentKind, version: item.version, programName: item.programName })), schools: schoolCatalog(schools).schools.map(item => ({ siteId: item.siteId, name: item.name })) };
}


export async function courseResults(id: string, input: unknown, userId: string): Promise<CourseResultsDto> {
  const query = CourseResultsQuerySchema.parse(input); const { scope } = await access(userId);
  return prisma.$transaction(async tx => {
    const course = await readCourse(id, scope, tx);
    if (course.status === "COMPLETED") {
      const publication = await tx.courseEditionPublication.findFirst({ where: { courseId: id }, orderBy: { version: "desc" } });
      if (!publication || publication.surveyDefinitionIds.some(definitionId => scope.excludedSurveyDefinitionIds.includes(definitionId))) throw fail("Publicación no disponible en tu alcance", 403);
      return (publication.snapshot as unknown as CourseReportPublication["snapshot"]).result;
    }
    return calculateCourseResults(id, query, scope, tx);
  }, { isolationLevel: "RepeatableRead", timeout: 30000 });
}
async function calculateCourseResults(id: string, query: { from?: string | undefined; to?: string | undefined }, scope: Awaited<ReturnType<typeof access>>["scope"], tx: Prisma.TransactionClient): Promise<CourseResultsDto> {
    const course = await readCourse(id, scope, tx); const allowed = await relations(course, tx);
    const application = { courseId: id, ...(query.from || query.to ? { date: { ...(query.from ? { gte: query.from } : {}), ...(query.to ? { lte: query.to } : {}) } } : {}) };
    const [rows, definitions, site] = await Promise.all([
      tx.submission.findMany({ where: { courseMembership: { application }, surveyDefinition: scopeToDefinitionWhere(scope) ?? {} }, include: responseInclude, orderBy: { id: "asc" } }),
      tx.surveyDefinition.findMany({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { OR: [{ id: course.primaryDefinitionId }, { submissions: { some: { courseMembership: { application } } } }] }] }, include: { questions: { include: { weight: { select: { factor: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] } }, orderBy: { id: "asc" } }),
      course.primaryDefinition.siteId ? tx.site.findUnique({ where: { id: course.primaryDefinition.siteId }, select: { name: true } }) : Promise.resolve(null),
    ]);
    const schoolCounts = new Map<string | null, number>();
    for (const row of rows) {
      if (row.reviewExcluded) continue;
      const school = responseGroupingContext(row).school;
      schoolCounts.set(school, (schoolCounts.get(school) ?? 0) + 1);
    }
    const schoolDistribution = [...schoolCounts].map(([school, count]) => ({ school, count }));
    const byId = new Map(definitions.map(definition => [definition.id, definition]));
    const receipts = rows.map(row => ({ definition: byId.get(row.surveyDefinitionId!)!, rawJsonData: row.rawJsonData, moment: row.surveyMoment, gender: responseGroupingContext(row).gender, excluded: row.reviewExcluded, contextPending: responseDto(course, row, allowed).issues.some(issue => issue !== "Respuesta excluida") }));
    const bases = courseResultBases(receipts, definitions);
    const aggregates = addCourseStandardDeviations(aggregateCourseQuestions(bases.questions, definitions), receipts, definitions);
    return { siteName: site?.name ?? "", schoolDistribution, courseId: course.id, name: course.name, isOpenPublic: course.isOpenPublic, school: course.isOpenPublic ? "Abierto al público" : course.school, siteId: course.siteId, activity: course.activity, revision: course.revision, expectedParticipants: course.expectedParticipants, expectedParticipantsPre: course.expectedParticipantsPre, expectedParticipantsPost: course.expectedParticipantsPost, calculatedAt: new Date().toISOString(), methodology: "approved_pre_post_v1", primaryDefinitionId: course.primaryDefinitionId, aggregates, coverageThreshold: 80, ...bases, distributions: definitions.filter(definition => definition.instrumentKind === "LEARNING").map(definition => { const parsed = AnalysisWeightsSchema.safeParse(definition.analysisWeights); const weights = parsed.success ? parsed.data.find(item => item.analysisType === "pre_post") : null; return { definitionId: definition.id, instrument: definition.instrumentName || "Instrumento", version: definition.version, standardDeviation: weights?.standardDeviation ?? "disabled", categoryWeights: weights?.categoryWeights ?? null, subcategoryWeights: weights?.subcategoryWeights ?? null }; }), pending: [
      "CQS y seguimiento se consultan por separado; no se incorporan a la comparación de aprendizaje.",
      "Resultados separados por versión; cambio relativo respecto de Pre, sin emparejar personas. Si Pre es cero o faltan datos, el cambio no está disponible.",
      "Cobertura: envíos admitidos de cada momento / participantes esperados del curso para ese momento × 100; umbral 80%. Los conteos no identifican personas únicas ni autorizan publicación.",
      "CQS y seguimiento son complementarios y no intervienen en estas puntuaciones.",
    ] };
}


function reportDraftDto(course: Course): CourseReportDraftDto {
  const stored = course.reportDraft as { draft?: unknown; savedAt?: unknown } | null;
  const parsed = CourseReportDraftSchema.safeParse(stored?.draft);
  if (stored && !parsed.success) throw fail("El borrador de reporte requiere revisión; no se reemplazó su contenido", 409);
  return { courseId: course.id, revision: course.revision, draft: parsed.success ? parsed.data : { templateKey: "course-impacts-general", textContent: {} }, savedAt: typeof stored?.savedAt === "string" ? stored.savedAt : null };
}
export async function getCourseReportDraft(id: string, userId: string) {
  const { scope } = await access(userId); return reportDraftDto(await readCourse(id, scope));
}
export async function saveCourseReportDraft(id: string, input: unknown, userId: string) {
  const data = SaveCourseReportDraftSchema.parse(input); const { actor, scope } = await access(userId);
  return prisma.$transaction(async tx => {
    const course = await readCourse(id, scope, tx); await lockCourse(course, data.expectedRevision, tx, scope);
    if (data.draft.categories) {
      const result = await calculateCourseResults(id, {}, scope, tx);
      try { selectCourseResultCategories(result, data.draft.categories); }
      catch (error) { throw fail(error instanceof Error ? error.message : "Selección de categorías inválida"); }
    }
    const savedAt = new Date().toISOString();
    const saved = await tx.courseEdition.update({ where: { id }, data: { reportDraft: { draft: data.draft, savedAt } as Prisma.InputJsonValue }, include: { primaryDefinition: true } });
    await audit(tx, actor, "COURSE_REPORT_DRAFT_SAVE", id, { templateKey: data.draft.templateKey, revision: saved.revision, categories: data.draft.categories ?? null });
    return reportDraftDto(saved);
  });
}

function publicationWhere(scope: Awaited<ReturnType<typeof access>>["scope"]): Prisma.CourseEditionPublicationWhereInput {
  return { ...(scope.siteIds ? { course: { siteId: { in: scope.siteIds } } } : {}), NOT: { surveyDefinitionIds: { hasSome: scope.excludedSurveyDefinitionIds } } };
}
const publicationInclude = { course: { select: { siteId: true } } } satisfies Prisma.CourseEditionPublicationInclude;
type PublicationRow = Prisma.CourseEditionPublicationGetPayload<{ include: typeof publicationInclude }>;
function publicationSummary(row: PublicationRow) { return { id: row.id, courseId: row.courseId, version: row.version, createdAt: row.createdAt.toISOString(), name: row.name, school: row.school, siteId: row.course.siteId }; }
function publicationDto(row: PublicationRow): CourseReportPublication {
  const snapshot = row.snapshot as unknown as CourseReportPublication["snapshot"];
  if (snapshot?.schemaVersion !== 1 || snapshot.component !== "learning" || !snapshot.document?.template || !snapshot.document.data) throw fail("La publicación requiere revisión; no se recalculará su contenido", 409);
  return { ...publicationSummary(row), snapshot };
}
export async function publishedReportFilterOptions(userId: string) {
  const { scope } = await access(userId);
  const [sites, definitions, publications] = await Promise.all([
    prisma.site.findMany({
      where: scope.siteIds ? { id: { in: scope.siteIds } } : {},
      select: { id: true, name: true, programs: true },
      orderBy: { name: "asc" },
    }),
    prisma.surveyDefinition.findMany({
      where: scopeToDefinitionWhere(scope) ?? {},
      select: { id: true, siteId: true, instrumentName: true, instrumentKind: true, version: true, programName: true },
      orderBy: [{ instrumentName: "asc" }, { version: "desc" }],
    }),
    prisma.courseEditionPublication.findMany({
      where: publicationWhere(scope),
      select: {
        id: true, name: true, school: true, version: true, createdAt: true, snapshot: true,
        course: { select: { id: true, siteId: true, primaryDefinitionId: true, applications: { select: { date: true } } } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    }),
  ]);
  return {
    sites,
    definitions: definitions.map(definition => ({
      id: definition.id, siteId: definition.siteId, name: definition.instrumentName || "Instrumento",
      kind: definition.instrumentKind, version: definition.version, program: definition.programName,
    })),
    publications: publications.map(item => ({
      id: item.id, name: item.name, school: item.school, version: item.version,
      courseId: item.course.id, siteId: item.course.siteId, definitionId: (item.snapshot as unknown as CourseReportPublication["snapshot"])?.result?.primaryDefinitionId ?? item.course.primaryDefinitionId,
      dates: [...new Set(item.course.applications.map(application => application.date))],
    })),
  };
}

export async function publishedReportAggregate(input: unknown, userId: string) {
  const filters = z.object({
    definitionId: z.string().uuid().optional(), siteId: z.string().uuid().optional(),
    program: z.string().max(200).optional(), from: z.string().date(), to: z.string().date(),
  }).strict().refine(value => value.from <= value.to, "Rango de fechas inválido").parse(input);
  const { scope } = await access(userId);
  const reopened = await prisma.auditLog.findMany({ where: { action: { in: ["COURSE_VERSION_UPDATE", "COURSE_CQS_VERSION_UPDATE", "COURSE_FOLLOWUP_VERSION_UPDATE", "COURSE_CONFIRM", "COURSE_BULK_REFRESH"] }, targetType: "CourseEdition", metadata: { path: ["reopenedPublished"], equals: true } }, select: { targetId: true } });
  const rows = await prisma.courseEditionPublication.findMany({
    where: { ...publicationWhere(scope), ...(filters.definitionId ? { surveyDefinitionIds: { has: filters.definitionId } } : {}), course: { AND: [
      ...(scope.siteIds ? [{ siteId: { in: scope.siteIds } }] : []),
      { OR: [{ status: "COMPLETED" }, { id: { in: reopened.flatMap(item => item.targetId ? [item.targetId] : []) } }] },
      { applications: { some: { definition: { instrumentKind: "LEARNING" } } } },
      ...(filters.siteId ? [{ siteId: filters.siteId }] : []),
      ...(filters.program ? [{ primaryDefinition: { programName: filters.program } }] : []),
    ] } },
    include: { course: { select: { siteId: true, applications: { where: { definition: { instrumentKind: "LEARNING" }, moment: { in: ["PRE", "POST"] } }, select: { date: true } } } } },
    orderBy: [{ version: "desc" }, { createdAt: "desc" }],
  });
  const latest = new Map<string, typeof rows[number]>();
  for (const row of rows) if ((!filters.definitionId || publicationDto(row).snapshot.result.primaryDefinitionId === filters.definitionId) && !latest.has(row.courseId)) latest.set(row.courseId, row);
  const matching = [...latest.values()].filter(row => row.course.applications.some(app => app.date >= filters.from && app.date <= filters.to));
  if (!matching.length) return null;
  if (matching.some(row => row.course.applications.some(app => app.date < filters.from || app.date > filters.to))) {
    throw fail("El rango incluye parcialmente un curso publicado. Amplía las fechas para incluir todas sus aplicaciones.", 400);
  }
  try {
    const snapshots = matching.map(row => publicationDto(row).snapshot);
    if (snapshots.length === 1 && !snapshots[0]!.quality) {
      return { ...snapshots[0]!.document, courseCount: 1, courseDates: matching[0]!.course.applications.map(app => app.date) };
    }
    const report = aggregatePublishedCourses(snapshots.map(snapshot => snapshot.result), snapshots.flatMap(snapshot => snapshot.quality ?? []));
    if (snapshots.some(snapshot => !snapshot.quality)) report.data.texts.seasonQualityIncomplete = "true";
    return { ...report, courseDates: matching.length === 1 ? matching[0]!.course.applications.map(app => app.date) : [] };
  } catch (error) {
    throw fail(error instanceof Error ? error.message : "No se pudo calcular el reporte", 400);
  }
}

async function cqsCorrections(tx: Prisma.TransactionClient, definitionId: string, courseId: string) {
  return tx.cqsResultCorrection.findMany({ where: { definitionId, scopeKey: { in: ["*", courseId] } } });
}

/** Store interpretation rules separately from instrument versions and original submissions. */
export async function saveCqsResultCorrection(courseId: string, definitionId: string, questionId: string, input: unknown, userId: string) {
  const data = z.object({ expectedRevision: z.number().int().nonnegative(), scope: z.enum(["course", "instrument"]), favorableOptions: z.array(z.string().min(1).max(500)).max(500).optional(), inverse: z.boolean().optional(), responseMappings: z.record(z.string().min(1).max(500), z.string().min(1).max(500)).refine(value => Object.keys(value).length <= 500).default({}) }).strict().parse(input);
  const { actor, scope } = await access(userId);
  if (data.scope === "instrument" && actor.role !== "SYSTEM_ADMIN") throw fail("Solo un administrador del sistema puede corregir todo el instrumento", 403);
  if (!["SYSTEM_ADMIN", "ORG_ADMIN"].includes(actor.role)) throw fail("No tienes permiso para corregir respuestas de calidad", 403);
  return prisma.$transaction(async tx => {
    const course = await readCourse(courseId, scope, tx);
    const allowed = await relations(course, tx);
    if (!allowed.has(definitionId)) throw fail("Vincula primero el instrumento de calidad", 404);
    const definition = await tx.surveyDefinition.findFirst({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { id: definitionId, siteId: course.siteId, instrumentKind: "CQS" }] }, include: { questions: true } });
    if (!definition) throw fail("Instrumento de calidad no disponible", 404);
    const question = definition.questions.find(item => item.externalId === questionId);
    const mapping = CqsMappingSchema.safeParse(definition.cqsMapping);
    const rule = mapping.success ? mapping.data.reportUses?.find(item => item.questionId === questionId) : undefined;
    if (!question || !rule || !["overall_satisfaction", "activity_satisfaction", "recommendation", "instructor_satisfaction"].includes(rule.use)) throw fail("La pregunta no tiene un uso de calidad configurable", 400);
    if (data.favorableOptions && (rule.use !== "recommendation" || data.favorableOptions.length !== 1 || !question.options.includes(data.favorableOptions[0]!))) throw fail("Selecciona una respuesta positiva válida para recomendación", 400);
    if (data.inverse !== undefined && rule.use === "recommendation") throw fail("La recomendación no utiliza escala invertida", 400);
    if (Object.values(data.responseMappings).some(value => !question.options.includes(value))) throw fail("Las respuestas corregidas deben corresponder a opciones del instrumento", 400);
    await lockCourse(course, data.expectedRevision, tx, scope);
    const scopeKey = data.scope === "instrument" ? "*" : courseId;
    const key = { definitionId, scopeKey, questionId };
    const previous = await tx.cqsResultCorrection.findUnique({ where: { definitionId_scopeKey_questionId: key } });
    const previousMappings = previous?.responseMappings && typeof previous.responseMappings === "object" && !Array.isArray(previous.responseMappings) ? previous.responseMappings : {};
    const responseMappings = { ...previousMappings, ...data.responseMappings } as Prisma.InputJsonValue;
    await tx.cqsResultCorrection.upsert({ where: { definitionId_scopeKey_questionId: key }, create: { ...key, responseMappings, ...(data.favorableOptions ? { favorableOptions: data.favorableOptions } : {}), ...(data.inverse !== undefined ? { inverse: data.inverse } : {}), updatedBy: actor.id }, update: { responseMappings, ...(data.favorableOptions ? { favorableOptions: data.favorableOptions } : {}), ...(data.inverse !== undefined ? { inverse: data.inverse } : {}), updatedBy: actor.id } });
    await audit(tx, actor, "CQS_RESULT_CORRECTION", courseId, { definitionId, questionId, scope: data.scope, mappedValues: Object.keys(data.responseMappings).length });
    return { revision: course.revision + 1 };
  }, { isolationLevel: "Serializable", timeout: 30000 });
}

async function readSeasonQuality(courseId: string, primary: Pick<CourseResultsDto, "aggregates" | "primaryDefinitionId" | "courseId" | "name">, scope: Awaited<ReturnType<typeof access>>["scope"]): Promise<CourseComplementResultsDto[]> {
  return prisma.$transaction(async tx => {
    const course = await readCourse(courseId, scope, tx);
    const allowed = await relations(course, tx);
    const definitions = await tx.surveyDefinition.findMany({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { id: { in: [...allowed] }, siteId: course.siteId, instrumentKind: "CQS" }] }, include: { questions: { include: { weight: { select: { factor: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] } } });
    return Promise.all(definitions.map(async definition => {
      const rows = await tx.submission.findMany({ where: { surveyDefinitionId: definition.id, courseMembership: { application: { courseId } } }, include: responseInclude, orderBy: { id: "asc" } });
      return complementaryResults(primary, definition, rows.map(row => ({ submissionId: row.id, definition, rawJsonData: row.rawJsonData, moment: row.surveyMoment, excluded: row.reviewExcluded, contextPending: responseDto(course, row, allowed).issues.some(issue => issue !== "Respuesta excluida") })), false, await cqsCorrections(tx, definition.id, courseId));
    }));
  }, { isolationLevel: "RepeatableRead", timeout: 30000 });
}

export async function internalCourseReport(input: unknown, userId: string) {
  const { courseIds } = z.object({ courseIds: z.array(z.string().uuid()).min(1).max(50).refine(ids => new Set(ids).size === ids.length, "No repitas cursos") }).parse(input);
  const { scope } = await access(userId);
  const courses = await prisma.courseEdition.findMany({ where: { ...courseWhere(scope), id: { in: courseIds }, status: { in: ["REVIEWED", "COMPLETED"] } }, select: { id: true, name: true, school: true, applications: { where: { definition: { instrumentKind: "LEARNING" }, moment: { in: ["PRE", "POST"] } }, select: { date: true } } } });
  if (courses.length !== courseIds.length) throw fail("Uno o más cursos no están revisados o no están disponibles en tu alcance", 403);
  const results: CourseResultsDto[] = [];
  for (const id of courseIds) results.push(await courseResults(id, {}, userId));
  const quality: CourseComplementResultsDto[] = [];
  for (let index = 0; index < results.length; index += 5) {
    quality.push(...(await Promise.all(results.slice(index, index + 5).map(result => readSeasonQuality(result.courseId, result, scope)))).flat());
  }
  let report;
  try { report = aggregatePublishedCourses(results, quality); }
  catch (error) { throw fail(error instanceof Error ? error.message : "No se pudieron combinar los cursos"); }
  report.template = { ...report.template, blocks: report.template.blocks.map(block => block.id === "course-review-context" ? { ...block, title: "Consulta interna", content: `Consulta temporal de ${courses.length} cursos revisados. No es una publicación.\nCursos: ${courses.map(course => `${course.name} (${course.school})`).join(", ")}\nEnvíos Pre: ${results.reduce((sum, result) => sum + result.preReceipts, 0)}; Post: ${results.reduce((sum, result) => sum + result.postReceipts, 0)}.` } : block) };
  return { ...report, courses: courses.map(course => ({ id: course.id, name: course.name, school: course.school, dates: course.applications.map(application => application.date) })) };
}

export async function dashboardSummary(input: unknown, userId: string, canViewInstructors = false) {
  const query = z.object({ siteId: z.string().uuid().optional(), year: z.coerce.number().int().min(2000).max(2100).optional(), program: z.string().max(200).optional() }).parse(input);
  const { scope } = await access(userId);
  const sites = await prisma.site.findMany({ where: { isActive: true, ...(scope.siteIds === undefined ? {} : { id: { in: scope.siteIds } }) }, select: { id: true, name: true, programs: true }, orderBy: { name: "asc" } });
  if (query.siteId && !sites.some(site => site.id === query.siteId)) throw fail("Sitio fuera de tu alcance", 403);
  const mexico = sites.find(site => site.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes("mexico"));
  const site = sites.find(item => item.id === query.siteId) ?? (scope.siteIds === undefined ? mexico : null) ?? sites[0];
  const year = query.year ?? new Date().getFullYear();
  const today = new Date();
  const thisYear = today.getFullYear();
  const currentEnd = year === thisYear ? `${year}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}` : `${year}-12-31`;
  const previousEnd = year === thisYear ? `${year-1}-${String(today.getMonth()+1).padStart(2,"0")}-${String(Math.min(today.getDate(), new Date(year-1, today.getMonth()+1, 0).getDate())).padStart(2,"0")}` : `${year-1}-12-31`;
  if (query.program && site && !site.programs.includes(query.program)) throw fail("Programa no disponible", 400);
  const found = site ? await prisma.courseEdition.findMany({ where: { ...courseWhere(scope), siteId: site.id, ...(query.program ? { primaryDefinition: { AND: [scopeToDefinitionWhere(scope) ?? {}, { programName: query.program }] } } : {}), applications: { some: { date: { gte: `${year-1}-01-01`, lte: currentEnd }, moment: { in: ["PRE", "POST"] }, definition: { AND: [scopeToDefinitionWhere(scope) ?? {}, { instrumentKind: "LEARNING" }] } } } }, select: { id: true, name: true, school: true, status: true, primaryDefinitionId: true, expectedParticipants: true, expectedParticipantsPre: true, expectedParticipantsPost: true, applications: { where: { moment: { in: ["PRE", "POST"] }, definition: { AND: [scopeToDefinitionWhere(scope) ?? {}, { instrumentKind: "LEARNING" }] } }, select: { date: true, moment: true } }, complements: { where: { definition: { AND: [scopeToDefinitionWhere(scope) ?? {}, { instrumentKind: "CQS" }] } }, select: { definitionId: true } } } }) : [];
  const courses = found.map(course => ({ ...course, date: course.applications.filter(app => app.moment === "PRE").map(app => app.date).sort()[0] ?? course.applications.map(app => app.date).sort()[0] ?? "" }));
  const current = courses.filter(course => course.date >= `${year}-01-01` && course.date <= currentEnd);
  const previous = courses.filter(course => course.date >= `${year-1}-01-01` && course.date <= previousEnd);
  const confirmed = current.filter(course => ["REVIEWED", "COMPLETED"].includes(course.status));
  const qualityCourses = [...confirmed, ...previous.filter(course => ["REVIEWED", "COMPLETED"].includes(course.status))].filter(course => course.complements.length);
  const quality = new Map<string, CourseComplementResultsDto[]>();
  for (let index = 0; index < qualityCourses.length; index += 5) {
    await Promise.all(qualityCourses.slice(index, index + 5).map(async course => {
      quality.set(course.id, await readSeasonQuality(course.id, { courseId: course.id, name: course.name, primaryDefinitionId: course.primaryDefinitionId, aggregates: [] }, scope));
    }));
  }
  const rowsFor = (items: typeof current) => aggregateSeasonQuality(items.flatMap(course => quality.get(course.id) ?? [])).flatMap(item => item.distributions);
  const measure = (items: typeof current, use: string) => {
    const rows = rowsFor(items).filter(row => row.reportUse === use && row.proposal && row.proposal.total > 0);
    if (rows.length !== 1) return { value: null, responses: 0, comparable: rows.length <= 1, key: null };
    return { value: rows[0]!.proposal!.percentage, responses: rows[0]!.proposal!.total, comparable: true, key: rows[0]!.id };
  };
  const satisfaction = measure(confirmed, "overall_satisfaction");
  const priorSatisfaction = measure(previous.filter(course => ["REVIEWED", "COMPLETED"].includes(course.status)), "overall_satisfaction");
  const recommendation = measure(confirmed, "recommendation");
  const activities = rowsFor(confirmed).filter(row => row.reportUse === "activity_satisfaction" && row.proposal && row.proposal.total > 0).map(row => ({ name: row.text, value: row.proposal!.percentage!, responses: row.proposal!.total })).sort((a,b) => b.value-a.value || b.responses-a.responses).slice(0,5);
  const monthly = Array.from({ length: 12 }, (_, index) => ({ month: index + 1, groups: confirmed.filter(course => Number(course.date.slice(5,7)) === index + 1).length }));
  const instructors = canViewInstructors ? await dashboardInstructorRanking(confirmed.map(course => course.id), userId) : [];
  const participants = confirmed.reduce((sum, course) => sum + (course.expectedParticipants ?? course.expectedParticipantsPre ?? course.expectedParticipantsPost ?? 0), 0);
  const missingParticipants = confirmed.filter(course => course.expectedParticipants === null && course.expectedParticipantsPre === null && course.expectedParticipantsPost === null).length;
  return { sites, siteId: site?.id ?? null, year, program: query.program ?? "", currentEnd, previousEnd, groups: confirmed.length, pending: current.filter(course => course.status === "DRAFT").length, participants, missingParticipants, satisfaction, priorSatisfaction, recommendation, activities, monthly, instructors };
}

export async function homeSummary(userId: string) {
  const { scope } = await access(userId);
  const definition = scopeToDefinitionWhere(scope) ?? {};
  const [reviewed, pending, responses, reports, recent] = await prisma.$transaction([
    prisma.courseEdition.count({ where: { ...courseWhere(scope), status: { in: ["REVIEWED", "COMPLETED"] } } }),
    prisma.courseEdition.count({ where: { ...courseWhere(scope), status: "DRAFT" } }),
    prisma.submission.count({ where: { surveyDefinition: { is: definition } } }),
    prisma.courseEditionPublication.count({ where: publicationWhere(scope) }),
    prisma.submission.findMany({ where: { surveyDefinition: { is: definition } }, select: { id: true, receivedAt: true, surveyDefinition: { select: { instrumentName: true, programName: true, site: { select: { name: true } } } } }, orderBy: [{ receivedAt: "desc" }, { id: "desc" }], take: 8 }),
  ]);
  return { reviewed, pending, responses, reports, recent: recent.map(row => ({ id: row.id, receivedAt: row.receivedAt.toISOString(), instrument: row.surveyDefinition?.instrumentName ?? "Sin nombre", program: row.surveyDefinition?.programName ?? "Sin definir", site: row.surveyDefinition?.site.name ?? "Sin definir" })) };
}

export async function listPublishedCourseReports(input: unknown, userId: string) {
  const query = CourseListQuerySchema.parse(input); const { scope } = await access(userId);
  const where: Prisma.CourseEditionPublicationWhereInput = { ...publicationWhere(scope), ...(query.school ? { school: { contains: query.school, mode: "insensitive" } } : {}) };
  const [total, rows] = await prisma.$transaction([prisma.courseEditionPublication.count({ where }), prisma.courseEditionPublication.findMany({ where, select: { id: true, courseId: true, version: true, createdAt: true, name: true, school: true, course: publicationInclude.course }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 25, skip: (query.page - 1) * 25 })]);
  return { rows: rows.map(({ course, ...row }) => ({ ...row, createdAt: row.createdAt.toISOString(), siteId: course.siteId })), page: query.page, total, totalPages: Math.ceil(total / 25) };
}
export async function publishedCourseReport(id: string, userId: string) {
  const { scope } = await access(userId); const row = await prisma.courseEditionPublication.findFirst({ where: { id, ...publicationWhere(scope) }, include: { course: { select: { siteId: true, applications: { where: { definition: { instrumentKind: "LEARNING" }, moment: { in: ["PRE", "POST"] } }, select: { date: true } } } } } });
  if (!row) throw fail("Publicación no disponible en tu alcance", 404);
  return { ...publicationDto(row), courseDates: [...new Set(row.course.applications.map(application => application.date))].sort() };
}
export async function courseReportHistory(courseId: string, input: unknown, userId: string) {
  const query = CourseListQuerySchema.parse(input); const { scope } = await access(userId); await readCourse(courseId, scope);
  const where = { ...publicationWhere(scope), courseId };
  const [total, rows] = await prisma.$transaction([prisma.courseEditionPublication.count({ where }), prisma.courseEditionPublication.findMany({ where, select: { id: true, courseId: true, version: true, createdAt: true, name: true, school: true, course: publicationInclude.course }, orderBy: { version: "desc" }, take: 25, skip: (query.page - 1) * 25 })]);
  return { rows: rows.map(row => ({ id: row.id, courseId: row.courseId, version: row.version, createdAt: row.createdAt.toISOString(), name: row.name, school: row.school, siteId: row.course.siteId })), page: query.page, total, totalPages: Math.ceil(total / 25) };
}
export async function publishCourseEdition(courseId: string, input: unknown, userId: string, complete = false) {
  const data = PublishCourseEditionSchema.parse(input); const { actor, scope } = await access(userId);
  if (!["SYSTEM_ADMIN", "ORG_ADMIN"].includes(actor.role)) throw fail("Solo administradores pueden publicar reportes", 403);
  try {
    return await prisma.$transaction(async tx => {
      const course = await readCourse(courseId, scope, tx);
      await tx.$queryRaw`SELECT "id" FROM "survey_definitions" WHERE "id" = ${course.primaryDefinitionId} FOR UPDATE`;
      if (course.status === "COMPLETED") throw fail("El curso ya está completado", 409);
      if (complete && course.status !== "REVIEWED") throw fail("Confirma el curso antes de completarlo", 409);
      if (course.revision !== data.expectedRevision) throw fail("El curso cambió; revisa y genera la vista previa de nuevo", 409);
      const latest = await tx.courseEditionPublication.findFirst({ where: { courseId }, orderBy: { version: "desc" }, select: { version: true } });
      if ((latest?.version ?? 0) !== data.expectedVersion) throw fail("El historial cambió; recarga antes de publicar", 409);
      const draft = reportDraftDto(course);
      if (data.categories) draft.draft = { ...draft.draft, categories: data.categories };
      if (complete) {
        draft.draft = { ...draft.draft, from: undefined, to: undefined };
        draft.savedAt = new Date().toISOString();
        await tx.courseEdition.update({ where: { id: courseId }, data: { reportDraft: { draft: draft.draft, savedAt: draft.savedAt } as unknown as Prisma.InputJsonValue } });
      } else if (!draft.savedAt) throw fail("Guarda el borrador antes de publicar");
      const definitions = await tx.surveyDefinition.findMany({ where: { OR: [{ id: course.primaryDefinitionId }, { submissions: { some: { courseMembership: { application: { courseId } } } } }] }, select: { id: true } });
      if (definitions.some(definition => scope.excludedSurveyDefinitionIds.includes(definition.id))) throw fail("El curso contiene instrumentos fuera de tu alcance", 403);
      let result = await calculateCourseResults(courseId, draft.draft, scope, tx);
      try { result = selectCourseResultCategories(result, draft.draft.categories); }
      catch (error) { throw fail(error instanceof Error ? error.message : "Selección de categorías inválida"); }
      if (!courseResponseCoverage(result.preReceipts, result.expectedParticipantsPre).meetsThreshold || !courseResponseCoverage(result.postReceipts, result.expectedParticipantsPost).meetsThreshold) throw fail("Se requiere cobertura de al menos 80% en Pre y Post sobre participantes esperados");
      if (result.contextPendingReceipts || result.sourcePendingReceipts || result.unsupportedVersionReceipts) throw fail("Revisa o excluye las respuestas pendientes antes de publicar", 409);
      if (await tx.submission.count({ where: { courseMembership: { application: { courseId } }, reviewExcluded: false, isDuplicate: true } })) throw fail("Revisa o excluye los envíos marcados como duplicados", 409);
      if (result.questions.some(question => !question.configurationReady || [question.pre, question.post].some(base => base.invalid || base.configurationPending || base.zeroMaximum || base.valid && (base.points === null || base.applicableMaximum === null)))) throw fail("Revisa las reglas y respuestas no válidas antes de publicar", 409);
      const index = result.aggregates.find(row => row.level === "index" && row.definitionId === course.primaryDefinitionId);
      if (!index || index.pre === null || index.post === null || result.aggregates.some(row => row.issue)) throw fail("Se requieren resultados Pre/Post y distribuciones completas para publicar");
      const allowed = await relations(course, tx);
      const qualityDefinitions = await tx.surveyDefinition.findMany({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { id: { in: [...allowed] }, siteId: course.siteId, instrumentKind: "CQS" }] }, include: { questions: { include: { weight: { select: { factor: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] } } });
      const quality = await Promise.all(qualityDefinitions.map(async definition => {
        const rows = await tx.submission.findMany({ where: { surveyDefinitionId: definition.id, courseMembership: { application: { courseId } } }, include: responseInclude, orderBy: { id: "asc" } });
        return complementaryResults(result, definition, rows.map(row => ({ submissionId: row.id, definition, rawJsonData: row.rawJsonData, moment: row.surveyMoment, excluded: row.reviewExcluded, contextPending: responseDto(course, row, allowed).issues.some(issue => issue !== "Respuesta excluida") })), true, await cqsCorrections(tx, definition.id, courseId));
      }));
      const snapshot: CourseReportPublication["snapshot"] = { schemaVersion: 1, component: "learning", quality: snapshotSeasonQuality(quality), result, draft: draft.draft, document: buildCourseReportPreview(result, draft.draft, true, quality) };
      const row = await tx.courseEditionPublication.create({ data: { courseId, version: data.expectedVersion + 1, actorId: actor.id, name: result.name, school: result.school, surveyDefinitionIds: definitions.map(definition => definition.id), snapshot: snapshot as unknown as Prisma.InputJsonValue }, include: publicationInclude });
      if (complete) {
        await tx.courseEdition.update({ where: { id: courseId }, data: { status: "COMPLETED", revision: { increment: 1 } } });
        await audit(tx, actor, "COURSE_COMPLETE", courseId, { publicationId: row.id, revision: course.revision + 1 });
      }
      await audit(tx, actor, "COURSE_REPORT_PUBLISH", courseId, { publicationId: row.id, version: row.version, revision: course.revision, component: "learning", categories: result.categorySelection ?? null });
      return publicationDto(row);
    }, { isolationLevel: "Serializable", timeout: 30000 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) throw fail("Hubo un cambio simultáneo; recarga y vuelve a publicar", 409);
    throw error;
  }
}

export async function reopenPublishedCourse(courseId: string, input: unknown, userId: string) {
  const data = z.object({ expectedRevision: z.number().int().nonnegative(), expectedVersion: z.number().int().positive() }).strict().parse(input);
  const { actor, scope } = await access(userId);
  if (!["SYSTEM_ADMIN", "ORG_ADMIN"].includes(actor.role)) throw fail("Solo administradores pueden reabrir reportes", 403);
  return prisma.$transaction(async tx => {
    const course = await readCourse(courseId, scope, tx);
    await tx.$queryRaw`SELECT "id" FROM "survey_definitions" WHERE "id" = ${course.primaryDefinitionId} FOR UPDATE`;
    const latest = await tx.courseEditionPublication.findFirst({ where: { courseId }, orderBy: { version: "desc" }, select: { id: true, version: true, surveyDefinitionIds: true } });
    if (!latest || latest.version !== data.expectedVersion || latest.surveyDefinitionIds.some(id => scope.excludedSurveyDefinitionIds.includes(id))) throw fail("La publicación cambió o no está disponible; recarga antes de continuar", 409);
    const updated = await tx.courseEdition.updateMany({ where: { id: courseId, status: "COMPLETED", revision: data.expectedRevision, ...courseWhere(scope) }, data: { status: "REVIEWED", revision: { increment: 1 } } });
    if (!updated.count) throw fail("El curso ya fue modificado; recarga antes de continuar", 409);
    await audit(tx, actor, "COURSE_REPORT_REOPEN", courseId, { publicationId: latest.id, version: latest.version, previousRevision: data.expectedRevision });
    return { courseId, revision: data.expectedRevision + 1 };
  }, { isolationLevel: "Serializable", timeout: 30000 });
}

// Reconcile only already-linked, accessible CQS responses. Existing identities and
// explicit manual decisions are preserved by groupMigratedCqsInstructors.
export async function syncCourseCqsInstructors(courseId: string, userId: string) {
 const { scope } = await access(userId);
 return prisma.$transaction(async tx => {
  const course = await readCourse(courseId, scope, tx);
  await tx.$queryRaw`SELECT "id" FROM "course_editions" WHERE "id" = ${course.id} FOR UPDATE`;
  const allowed = await relations(course, tx);
  const responses = await tx.submission.findMany({ where: { isDuplicate: false, reviewExcluded: false, courseMembership: { application: { courseId } }, surveyDefinition: { AND: [scopeToDefinitionWhere(scope) ?? {}, { id: { in: [...allowed] }, siteId: course.siteId, instrumentKind: "CQS" }] } }, select: { jotformSubmissionId: true, rawJsonData: true, surveyDefinition: { include: { questions: { include: { weight: { select: { factor: true } } } } } } }, orderBy: { id: "asc" } });
  const allowedNames = new Set<string>();
  for (const row of responses) {
   await groupMigratedCqsInstructors(tx, row.jotformSubmissionId);
   const definition = row.surveyDefinition;
   const mapping = CqsMappingSchema.safeParse(definition?.cqsMapping), answers = definition ? courseResultsAnswers(row.rawJsonData, definition) : null;
   if (mapping.success && answers) for (const slot of mapping.data.instructors) {
    const values = answers.get(slot.nameQuestion) ?? [];
    if (values.length === 1 && typeof values[0] === "string") allowedNames.add(values[0].normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("und"));
   }
  }
  const identities = await tx.cqsInstructorIdentity.findMany({ where: { courseId, nameKey: { in: [...allowedNames] }, instructor: { isActive: true, sites: { some: { siteId: course.siteId } } } }, select: { instructor: { select: { id: true, name: true } } } });
  return { instructors: [...new Map(identities.map(item => [item.instructor.id, item.instructor])).values()].sort((a, b) => a.name.localeCompare(b.name)) };
 }, { timeout: 60000 });
}

export async function courseComplementResults(courseId: string, definitionId: string, userId: string) {
 const {actor,scope}=await access(userId);
 return prisma.$transaction(async tx=>{
  const course=await readCourse(courseId,scope,tx);const allowed=await relations(course,tx);
  if(!allowed.has(definitionId))throw fail("Vincula primero el instrumento a esta edición",404);
  const definition=await tx.surveyDefinition.findFirst({where:{AND:[scopeToDefinitionWhere(scope) ?? {},{id:definitionId,siteId:course.siteId,OR:[{instrumentKind:"CQS"},{instrumentKind:"FOLLOW_UP",programName:course.primaryDefinition.programName}]}]},include:{questions:{include:{weight:{select:{factor:true}}},orderBy:[{createdAt:"asc"},{id:"asc"}]}}});
  if(!definition)throw fail("Instrumento complementario no disponible",404);
  const rows=await tx.submission.findMany({where:{surveyDefinitionId:definitionId,courseMembership:{application:{courseId}}},include:responseInclude,orderBy:{id:"asc"}});
  const primary=await calculateCourseResults(courseId,{},scope,tx);
  return complementaryResults(primary,definition,rows.map(row=>({submissionId:row.id,definition,rawJsonData:row.rawJsonData,moment:row.surveyMoment,excluded:row.reviewExcluded,contextPending:responseDto(course,row,allowed).issues.some(issue=>issue!=="Respuesta excluida")})), ["SYSTEM_ADMIN", "ORG_ADMIN"].includes(actor.role), await cqsCorrections(tx, definition.id, courseId));
 },{isolationLevel:"RepeatableRead",timeout:30000});
}

export async function splitCourseApplication(id: string, applicationId: string, input: unknown, userId: string) {
  const data = z.object({ expectedRevision: z.number().int().nonnegative() }).strict().parse(input);
  const { actor, scope } = await access(userId);
  return prisma.$transaction(async tx => {
    const course = await readCourse(id, scope, tx);
    await lockCourse(course, data.expectedRevision, tx, scope);
    const application = await tx.courseApplication.findFirst({ where: { id: applicationId, courseId: id,
      definition: scopeToDefinitionWhere(scope) ?? {}, memberships: { some: {} } } });
    if (!application) throw fail("Aplicación no disponible en este curso", 404);
    const separated = await tx.courseEdition.create({ data: {
      siteId: course.siteId, primaryDefinitionId: course.primaryDefinitionId,
      school: course.school, isOpenPublic: course.isOpenPublic, activity: course.activity,
      name: `${course.activity} · ${application.date} · ${application.moment}`.slice(0, 200),
      createdBy: actor.id,
    } });
    const members = await tx.courseMembership.findMany({ where: { applicationId }, select: { submissionId: true } });
    await tx.submission.updateMany({ where: { id: { in: members.map(row => row.submissionId) } }, data: { autoCourseDisabled: true } });
    await tx.courseApplication.update({ where: { id: applicationId }, data: { courseId: separated.id } });
    await tx.courseComplement.createMany({ data: (await tx.courseComplement.findMany({ where: { courseId: id } })).map(item => ({
      courseId: separated.id, definitionId: item.definitionId, createdBy: actor.id,
    })) });
    await audit(tx, actor, "COURSE_APPLICATION_SPLIT", id, { applicationId, destinationCourseId: separated.id, responseCount: members.length });
    return { saved: true, courseId: separated.id };
  }, { timeout: 15000 });
}

export async function confirmCourseSelection(input: unknown, userId: string) {
  const data = z.object({
    participants: z.number().int().min(1).max(2147483647),
    manuallyGrouped: z.boolean().optional(),
    school: z.string().trim().max(200),
    isOpenPublic: z.boolean().default(false),
    corrections: z.array(z.object({ id: z.string().uuid(), activity: z.string().trim().min(1).max(200).optional(), date: z.string().date().optional(), school: z.string().trim().min(1).max(200).optional(), moment: z.enum(["PRE", "POST"]).optional() }).strict()).max(2000).optional(),
    responses: z.array(z.object({ id: z.string().uuid(), contextRevision: z.number().int().nonnegative() }).strict()).min(1).max(2000)
      .refine(rows => new Set(rows.map(row => row.id)).size === rows.length, "Respuestas repetidas"),
  }).strict().parse(input);
  const { actor, scope } = await access(userId);
  return prisma.$transaction(async tx => {
    const ids = data.responses.map(row => row.id);
    const initial = await tx.submission.findMany({ where: { id: { in: ids }, surveyDefinition: scopeToDefinitionWhere(scope) ?? {} }, select: { surveyDefinitionId: true } });
    if (initial.length !== ids.length || new Set(initial.map(row => row.surveyDefinitionId)).size !== 1 || !initial[0]?.surveyDefinitionId) throw fail("Selecciona respuestas de un mismo instrumento autorizado");
    if (data.corrections && (new Set(data.corrections.map(item => item.id)).size !== data.corrections.length || data.corrections.some(item => !ids.includes(item.id)))) throw fail("Las correcciones no corresponden a la selección");
    const definitionId = initial[0].surveyDefinitionId;
    await tx.$queryRaw`SELECT "id" FROM "survey_definitions" WHERE "id" = ${definitionId} FOR UPDATE`;
    const rows = await tx.submission.findMany({ where: { id: { in: ids }, surveyDefinition: scopeToDefinitionWhere(scope) ?? {} },
      include: { ...responseInclude, courseMembership: { include: { application: { include: { course: true } } } } } });
    const definition = rows[0]?.surveyDefinition;
    if (definition?.instrumentKind !== "LEARNING") throw fail("Selecciona una evaluación de aprendizaje");
    const version = await tx.surveyDefinition.findUniqueOrThrow({ where: { id: definitionId }, select: { configurationVersion: true } });
    if (version.configurationVersion !== 4) throw fail("La confirmación requiere un instrumento configurado con el asistente actual");
    const corrections = new Map((data.corrections ?? []).map(item => [item.id, item]));
    const effective = rows.map(row => {
      const original = responseGroupingContext(row); const correction = corrections.get(row.id);
      return { row, original, correction, context: { ...original, ...(correction?.activity !== undefined ? { activity: correction.activity } : {}), ...(correction?.date !== undefined ? { date: correction.date } : {}), ...(correction?.school !== undefined ? { school: correction.school } : {}) }, moment: correction?.moment ?? row.surveyMoment };
    });
    const contexts = effective.map(item => item.context);
    const dates = new Set(contexts.map(context => context.date));
    const activities = new Set(contexts.map(context => normalized(context.activity)));
    if (dates.has(null) || activities.size !== 1 || activities.has("")) throw fail("Selecciona respuestas con fechas válidas y la misma actividad");
    if (!effective.some(item => !item.row.reviewExcluded && item.moment === "PRE") || !effective.some(item => !item.row.reviewExcluded && item.moment === "POST")) throw fail("El curso requiere respuestas Pre y Post");
    if (effective.some(item => !["PRE", "POST"].includes(item.moment))) throw fail("Corrige los momentos antes de confirmar");
    const schools = new Map<string, number>();
    for (const context of contexts) if (context.school) schools.set(context.school, (schools.get(context.school) ?? 0) + 1);
    const school = [...schools.keys()].find(value => normalized(value) === normalized(data.school));
    if (!data.isOpenPublic && !school) throw fail("Selecciona una escuela detectada en las respuestas del curso");
    if (data.isOpenPublic && data.school) throw fail("Un curso abierto al público no tiene escuela principal");
    for (const row of rows) {
      const membership = row.courseMembership;
      const unresolved = (row.rawJsonData as Prisma.JsonObject | null)?.unresolvedAnswers;
      if (row.status === "ERROR" || row.status === "COMPLETADO" || row.isDuplicate || Array.isArray(unresolved) && unresolved.length) throw fail("Revisa errores, duplicados y respuestas de origen antes de confirmar");
      if (membership && (membership.createdBy !== "system" || membership.application.course.status !== "DRAFT")) throw fail("Hay respuestas ya confirmadas o vinculadas manualmente; recarga y revisa", 409);
      const expected = data.responses.find(item => item.id === row.id)!;
      if (row.contextRevision !== expected.contextRevision) throw fail("Una respuesta cambió; recarga antes de confirmar", 409);
    }
    const activity = contexts[0]!.activity!;
    const draftIds = new Set(rows.flatMap(row => row.courseMembership ? [row.courseMembership.application.courseId] : []));
    const draftId = draftIds.size === 1 && rows.every(row => row.courseMembership) ? [...draftIds][0] : undefined;
    const entireDraft = draftId && await tx.courseMembership.count({ where: { application: { courseId: draftId, definitionId } } }) === rows.length;
    const dataForCourse = {
      status: "REVIEWED" as const, name: `${activity} · ${[...dates].sort().join(" / ")}`.slice(0, 200), school: data.isOpenPublic ? "" : school!, isOpenPublic: data.isOpenPublic, activity,
      expectedParticipants: data.participants, expectedParticipantsPre: data.participants, expectedParticipantsPost: data.participants,
    };
    const course = entireDraft ? await tx.courseEdition.update({ where: { id: draftId }, data: { ...dataForCourse, revision: { increment: 1 } } }) : await tx.courseEdition.create({ data: { ...dataForCourse, siteId: definition.siteId, primaryDefinitionId: definitionId, createdBy: actor.id } });
    for (const item of effective) {
      const { row, correction, context, moment } = item;
      const changed = await tx.submission.updateMany({ where: { id: row.id, contextRevision: row.contextRevision }, data: { contextRevision: { increment: 1 }, ...(correction?.activity !== undefined ? { reviewActivity: correction.activity } : {}), ...(correction?.date !== undefined ? { reviewDate: correction.date } : {}), ...(correction?.school !== undefined ? { reviewSchool: correction.school } : {}), ...(correction?.moment !== undefined ? { surveyMoment: correction.moment, reviewMoment: correction.moment, isPre: correction.moment === "PRE" } : {}), ...(correction ? { reviewedBy: actor.id, reviewedAt: new Date() } : {}) } });
      if (!changed.count) throw fail("Una respuesta cambió; recarga antes de confirmar", 409);
      const date = context.date!;
      const contextKey = createHash("sha256").update(JSON.stringify([definitionId, date, moment])).digest("hex");
      const application = await tx.courseApplication.upsert({ where: { courseId_contextKey: { courseId: course.id, contextKey } }, create: { courseId: course.id, definitionId, contextKey, date, moment }, update: {} });
      await tx.courseMembership.upsert({ where: { submissionId: row.id }, create: { submissionId: row.id, applicationId: application.id, contextRevision: row.contextRevision + 1, createdBy: actor.id }, update: { applicationId: application.id, contextRevision: row.contextRevision + 1, createdBy: actor.id } });
      if (row.courseMembership && row.courseMembership.application.courseId !== course.id) await tx.courseEdition.update({ where: { id: row.courseMembership.application.courseId }, data: { revision: { increment: 1 } } });
    }
    await audit(tx, actor, "COURSE_CONFIRM", course.id, { responseIds: ids, participants: data.participants, manuallyGrouped: data.manuallyGrouped ?? draftIds.size > 1, dates: [...dates], school: data.isOpenPublic ? null : school, isOpenPublic: data.isOpenPublic, corrections: effective.filter(item => item.correction).map(item => ({ id: item.row.id, previous: { activity: item.original.activity, date: item.original.date, school: item.original.school, moment: item.row.surveyMoment }, changes: item.correction! })) });
    return { saved: true, courseId: course.id };
  }, { timeout: 30000 });
}

/** Merge complete selected courses and additional learning responses into a chosen course. */
export async function mergeCourseSelection(input: unknown, userId: string) {
 const data = z.object({ targetCourseId: z.string().uuid(), participants: z.number().int().min(1).max(2147483647), school: z.string().trim().max(200).optional(), courses: z.array(z.object({ id: z.string().uuid(), revision: z.number().int().nonnegative() }).strict()).min(1).max(100).refine(rows => new Set(rows.map(row => row.id)).size === rows.length), responses: z.array(z.object({ id: z.string().uuid(), contextRevision: z.number().int().nonnegative() }).strict()).min(1).max(2000).refine(rows => new Set(rows.map(row => row.id)).size === rows.length), corrections: z.array(z.object({ id: z.string().uuid(), activity: z.string().trim().min(1).max(200).optional(), date: z.string().date().optional(), school: z.string().trim().min(1).max(200).optional(), moment: z.enum(["PRE", "POST"]).optional() }).strict()).max(2000).optional() }).strict().parse(input);
 const { actor, scope } = await access(userId); const ids = data.courses.map(row => row.id);
 if (!ids.includes(data.targetCourseId)) throw fail("Selecciona el curso principal entre los cursos elegidos");
 if (data.corrections && (new Set(data.corrections.map(row => row.id)).size !== data.corrections.length || data.corrections.some(row => !data.responses.some(answer => answer.id === row.id)))) throw fail("Las correcciones no corresponden a las respuestas seleccionadas");
 return prisma.$transaction(async tx => {
  await tx.$queryRaw`SELECT "id" FROM "course_editions" WHERE "id" IN (${Prisma.join([...ids].sort())}) ORDER BY "id" FOR UPDATE`;
  const courses = await tx.courseEdition.findMany({ where: { id: { in: ids }, ...courseWhere(scope) }, include: { primaryDefinition: true, complements: { include: { definition: true } } } });
  if (courses.length !== ids.length) throw fail("Un curso ya no está disponible en tus sitios autorizados", 404);
  const target = courses.find(course => course.id === data.targetCourseId)!;
  if (courses.some(course => course.siteId !== target.siteId || course.primaryDefinitionId !== target.primaryDefinitionId || course.primaryDefinition.instrumentKind !== "LEARNING")) throw fail("Los cursos deben pertenecer al mismo sitio y versión del instrumento de aprendizaje");
  if (courses.some(course => course.revision !== data.courses.find(value => value.id === course.id)?.revision)) throw fail("Un curso cambió; vuelve a consultar antes de agrupar", 409);
  if (courses.some(course => !["DRAFT", "REVIEWED", "COMPLETED"].includes(course.status))) throw fail("Uno de los cursos no está disponible para agrupar", 409);
  const completedIds = courses.filter(course => course.status === "COMPLETED").map(course => course.id);
  const publishedIds = (await tx.courseEditionPublication.findMany({ where: { courseId: { in: ids } }, select: { courseId: true }, distinct: ["courseId"] })).map(row => row.courseId);
  for (const courseId of completedIds) if (!publishedIds.includes(courseId)) throw fail("Un curso completado no tiene una publicación conservada", 409);
  const definitions = [...new Set(courses.flatMap(course => [course.primaryDefinitionId, ...course.complements.map(item => item.definitionId)]))];
  if (definitions.some(id => scope.excludedSurveyDefinitionIds.includes(id)) || courses.some(course => course.complements.some(item => item.definition.siteId !== target.siteId))) throw fail("No tienes acceso a todos los instrumentos de los cursos seleccionados", 403);
  if (await tx.coursePublication.count({ where: { surveyDefinitionIds: { hasSome: definitions } } })) throw fail("Hay una publicación histórica que requiere revisión individual", 409);
  const rows = await tx.submission.findMany({ where: { id: { in: data.responses.map(row => row.id) }, surveyDefinition: scopeToDefinitionWhere(scope) ?? {} }, include: { ...responseInclude, courseMembership: { include: { application: { include: { course: true } } } } } });
  if (rows.length !== data.responses.length || rows.some(row => row.surveyDefinitionId !== target.primaryDefinitionId)) throw fail("Las respuestas deben usar la misma versión del instrumento de aprendizaje");
  const linkedLearning = await tx.courseMembership.findMany({ where: { application: { courseId: { in: ids } }, submission: { surveyDefinition: { instrumentKind: "LEARNING" } } }, select: { submissionId: true } });
  const selected = new Set(data.responses.map(row => row.id)); if (linkedLearning.some(row => !selected.has(row.submissionId))) throw fail("Faltan respuestas de un curso seleccionado; recarga la lista", 409);
  const corrections = new Map((data.corrections ?? []).map(row => [row.id, row]));
  const effective = rows.map(row => { const original = responseGroupingContext(row), correction = corrections.get(row.id); return { row, correction, context: { ...original, ...(correction?.activity !== undefined ? { activity: correction.activity } : {}), ...(correction?.school !== undefined ? { school: correction.school } : {}), ...(correction?.date !== undefined ? { date: correction.date } : {}) }, moment: correction?.moment ?? row.surveyMoment }; });
  if (data.school && !effective.some(item => normalized(item.context.school) === normalized(data.school!))) throw fail("La escuela principal debe pertenecer a las respuestas seleccionadas");
  const dates = new Set(effective.map(item => item.context.date)), activities = new Set(effective.map(item => normalized(item.context.activity)));
  if (dates.has(null) || activities.size !== 1 || activities.has("")) throw fail("Selecciona respuestas con fechas válidas y la misma actividad");
  if (effective.some(item => !["PRE", "POST"].includes(item.moment)) || !effective.some(item => !item.row.reviewExcluded && item.moment === "PRE") || !effective.some(item => !item.row.reviewExcluded && item.moment === "POST")) throw fail("El curso requiere respuestas válidas Pre y Post");
  for (const item of effective) { const row = item.row, membership = row.courseMembership; const unresolved = (row.rawJsonData as Prisma.JsonObject | null)?.unresolvedAnswers; if (row.contextRevision !== data.responses.find(value => value.id === row.id)?.contextRevision) throw fail("Una respuesta cambió; recarga antes de confirmar", 409); if (membership && !ids.includes(membership.application.courseId)) throw fail("Una respuesta pertenece a un curso que no seleccionaste", 409); if (row.isDuplicate || row.status === "ERROR" || !membership && row.status === "COMPLETADO" || Array.isArray(unresolved) && unresolved.length) throw fail("Revisa errores, duplicados y respuestas de origen antes de agrupar"); }
  const otherIds = ids.filter(id => id !== target.id);
  const extra = await tx.submission.findMany({ where: { courseMembership: { application: { courseId: { in: otherIds } } }, NOT: { id: { in: [...selected] } } }, include: { ...responseInclude, courseMembership: { include: { application: { include: { course: true } } } } } });
  if (extra.some(row => !row.surveyDefinitionId || !definitions.includes(row.surveyDefinitionId) || scope.excludedSurveyDefinitionIds.includes(row.surveyDefinitionId))) throw fail("Un curso contiene respuestas de un instrumento no disponible", 403);
  const targetCorrections = await tx.cqsResultCorrection.findMany({ where: { scopeKey: target.id } });
  const copied = new Map(targetCorrections.map(item => [JSON.stringify([item.definitionId, item.questionId]), item]));
  const sourceCorrections = await tx.cqsResultCorrection.findMany({ where: { scopeKey: { in: otherIds } } });
  for (const correction of sourceCorrections) { const key = JSON.stringify([correction.definitionId, correction.questionId]), prior = copied.get(key); if (prior && JSON.stringify([prior.inverse, prior.favorableOptions, prior.responseMappings]) !== JSON.stringify([correction.inverse, correction.favorableOptions, correction.responseMappings])) throw fail("Los cursos tienen correcciones CQS diferentes; revisa esa pregunta antes de agrupar", 409); if (!prior) copied.set(key, correction); }
  const identities = await tx.cqsInstructorIdentity.findMany({ where: { courseId: { in: ids } } });
  const identityByName = new Map<string, string>(); for (const identity of identities) { const existing = identityByName.get(identity.nameKey); if (existing && existing !== identity.instructorId) throw fail("Los cursos asignan el mismo nombre a instructores diferentes; corrígelo antes de agrupar", 409); identityByName.set(identity.nameKey, identity.instructorId); }
  for (const course of courses) {
   for (const complement of course.complements) await tx.courseComplement.upsert({ where: { courseId_definitionId: { courseId: target.id, definitionId: complement.definitionId } }, create: { courseId: target.id, definitionId: complement.definitionId, createdBy: actor.id }, update: {} });
   if (course.id !== target.id) { const links = await tx.courseInstructor.findMany({ where: { courseId: course.id } }); for (const link of links) await tx.courseInstructor.upsert({ where: { instructorId_courseId: { instructorId: link.instructorId, courseId: target.id } }, create: { instructorId: link.instructorId, courseId: target.id, createdBy: actor.id }, update: {} }); }
  }
  for (const identity of identities.filter(item => item.courseId !== target.id)) await tx.cqsInstructorIdentity.upsert({ where: { courseId_nameKey: { courseId: target.id, nameKey: identity.nameKey } }, create: { courseId: target.id, nameKey: identity.nameKey, sourceName: identity.sourceName, instructorId: identity.instructorId, createdBy: actor.id }, update: {} });
  // Preserve explicit instructor removals when CQS responses move to the main course.
  const instructorDecisions = await Promise.all([target.id, ...otherIds].map(courseId => tx.auditLog.findMany({ where: { targetType: "Instructor", action: { in: ["CQS_INSTRUCTOR_REMOVE", "CQS_INSTRUCTOR_CONFIRM", "CQS_INSTRUCTOR_AUTO_LINK"] }, metadata: { path: ["courseId"], equals: courseId } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] })));
  const decided = new Set<string>();
  for (const [index, decisions] of instructorDecisions.entries()) for (const decision of decisions) {
   const metadata = decision.metadata as Prisma.JsonObject | null; const sourceName = typeof metadata?.sourceName === "string" ? metadata.sourceName : "";
   if (!decision.targetId || !sourceName) continue;
   const key = JSON.stringify([decision.targetId, sourceName]);
   if (index === 0) { decided.add(key); continue; }
   if (decided.has(key)) continue;
   decided.add(key);
   if (decision.action === "CQS_INSTRUCTOR_REMOVE") await tx.auditLog.create({ data: { actorId: actor.id, actorUsername: actor.username, actorRole: actor.role, actorOrganizationId: actor.organizationId, action: "CQS_INSTRUCTOR_REMOVE", targetType: "Instructor", targetId: decision.targetId, metadata: { courseId: target.id, sourceName, mergedFromCourseId: otherIds[index - 1]! } } });
  }
  for (const correction of copied.values()) if (correction.scopeKey !== target.id) await tx.cqsResultCorrection.create({ data: { definitionId: correction.definitionId, scopeKey: target.id, questionId: correction.questionId, inverse: correction.inverse, ...(correction.favorableOptions === null ? {} : { favorableOptions: correction.favorableOptions as Prisma.InputJsonValue }), responseMappings: correction.responseMappings === null ? Prisma.JsonNull : correction.responseMappings as Prisma.InputJsonValue, updatedBy: actor.id } });
  const previousApplications = new Set<string>();
  for (const item of effective) {
   const { row, correction, context, moment } = item;
   const nextRevision = row.contextRevision + 1;
   if (!(await tx.submission.updateMany({ where: { id: row.id, contextRevision: row.contextRevision }, data: { contextRevision: { increment: 1 }, ...(correction?.activity !== undefined ? { reviewActivity: correction.activity } : {}), ...(correction?.date !== undefined ? { reviewDate: correction.date } : {}), ...(correction?.school !== undefined ? { reviewSchool: correction.school } : {}), ...(correction?.moment !== undefined ? { surveyMoment: correction.moment, reviewMoment: correction.moment } : {}), ...(correction ? { reviewedBy: actor.id, reviewedAt: new Date() } : {}) } })).count) throw fail("Una respuesta cambió; vuelve a consultar", 409);
   const date = context.date!; const contextKey = createHash("sha256").update(JSON.stringify([target.primaryDefinitionId, date, moment])).digest("hex");
   const application = await tx.courseApplication.upsert({ where: { courseId_contextKey: { courseId: target.id, contextKey } }, create: { courseId: target.id, contextKey, definitionId: target.primaryDefinitionId, date, moment }, update: {} });
   if (row.courseMembership) previousApplications.add(row.courseMembership.application.id);
   await tx.courseMembership.upsert({ where: { submissionId: row.id }, create: { submissionId: row.id, applicationId: application.id, contextRevision: nextRevision, createdBy: actor.id }, update: { applicationId: application.id, contextRevision: nextRevision, createdBy: actor.id } });
  }
  for (const row of extra) {
   const old = row.courseMembership!.application, contextKey = createHash("sha256").update(JSON.stringify([old.definitionId, old.date, old.moment])).digest("hex");
   const application = await tx.courseApplication.upsert({ where: { courseId_contextKey: { courseId: target.id, contextKey } }, create: { courseId: target.id, contextKey, definitionId: old.definitionId, date: old.date, moment: old.moment }, update: {} });
   if (!(await tx.submission.updateMany({ where: { id: row.id, contextRevision: row.contextRevision }, data: { contextRevision: { increment: 1 } } })).count) throw fail("Una respuesta complementaria cambió; vuelve a consultar", 409);
   previousApplications.add(old.id); await tx.courseMembership.update({ where: { submissionId: row.id }, data: { applicationId: application.id, contextRevision: row.contextRevision + 1, createdBy: actor.id } });
  }
  await tx.courseApplication.deleteMany({ where: { id: { in: [...previousApplications] }, courseId: { notIn: publishedIds }, memberships: { none: {} } } });
  await tx.courseEdition.update({ where: { id: target.id }, data: { status: "REVIEWED", revision: { increment: 1 }, ...(data.school && !target.isOpenPublic ? { school: data.school } : {}), activity: effective[0]!.context.activity!, expectedParticipants: data.participants, expectedParticipantsPre: data.participants, expectedParticipantsPost: data.participants } });
  for (const id of otherIds) await tx.courseEdition.update({ where: { id }, data: { revision: { increment: 1 } } });
  await audit(tx, actor, "COURSE_CONFIRM", target.id, { responseIds: data.responses.map(row => row.id), participants: data.participants, manuallyGrouped: true, mergedCourses: otherIds, dates: [...dates].sort(), reopenedPublished: target.status === "COMPLETED" });
  return { saved: true, courseId: target.id, responses: rows.length + extra.length };
 }, { isolationLevel: "Serializable", timeout: 60000 });
}

// Read-only preview: each course is evaluated independently before any update.
export async function previewCourseVersionUpdates(formId: string, input: unknown, userId: string) {
  const request = z.object({ targetDefinitionId: z.string().uuid(), courseIds: z.array(z.string().uuid()).min(1).max(100) }).strict().refine(value => new Set(value.courseIds).size === value.courseIds.length).parse(input);
  const { actor, scope } = await access(userId);
  if (actor.role !== "SYSTEM_ADMIN") throw fail("Solo el administrador del sistema puede actualizar versiones de cursos", 403);
  return prisma.$transaction(async tx => {
    const target = await tx.surveyDefinition.findFirst({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { id: request.targetDefinitionId, jotformFormId: formId, instrumentKind: "LEARNING", configurationVersion: 4 }] }, include: { questions: { include: { weight: { select: { factor: true } } }, orderBy: { id: "asc" } } } });
    if (!target) throw fail("Versión de destino no disponible", 404);
    const previews = [];
    for (const courseId of request.courseIds) {
      const course = await readCourse(courseId, scope, tx);
      if (course.primaryDefinition.jotformFormId !== formId || course.siteId !== target.siteId || course.primaryDefinition.version >= target.version) throw fail("El curso no pertenece a una versión anterior compatible", 409);
      const source = await tx.surveyDefinition.findUniqueOrThrow({ where: { id: course.primaryDefinitionId }, include: { questions: { include: { weight: { select: { factor: true } } }, orderBy: { id: "asc" } } } });
      const allowed = await relations(course, tx);
      const rows = await tx.submission.findMany({ where: { courseMembership: { application: { courseId } }, surveyDefinitionId: source.id }, include: responseInclude, orderBy: { id: "asc" } });
      const compatibility = inspectCourseVersion(source, target, rows);
      const contextIssues = rows.filter(row => responseDto(course, row, allowed).issues.some(issue => issue !== "Respuesta excluida")).length;
      const otherVersions = await tx.submission.count({ where: { courseMembership: { application: { courseId } }, surveyDefinition: { instrumentKind: "LEARNING", id: { not: source.id } } } });
      const publicationCount = course.status === "COMPLETED" ? await tx.courseEditionPublication.count({ where: { courseId } }) : 0;
      const legacyPublication = await tx.coursePublication.count({ where: { surveyDefinitionIds: { has: source.id } } });
      const reasons = [...compatibility.issues.map(issue => issue.question ? `${issue.question}: ${issue.issue}` : issue.issue), ...(contextIssues ? [`${contextIssues} respuestas tienen contexto pendiente de revisión`] : []), ...(otherVersions ? ["El curso contiene respuestas de otra versión de aprendizaje"] : []), ...(source.programName !== target.programName || source.activityName !== target.activityName ? ["Cambió el programa o la actividad del instrumento"] : []), ...(legacyPublication ? ["Existe una publicación histórica anterior que requiere revisión"] : []), ...(course.status === "COMPLETED" && !publicationCount ? ["El curso está completado pero no tiene una publicación conservada"] : [])];
      const base = rows.map(row => ({ rawJsonData: row.rawJsonData, moment: row.surveyMoment, excluded: row.reviewExcluded, contextPending: responseDto(course, row, allowed).issues.some(issue => issue !== "Respuesta excluida") }));
      const aggregate = (definition: typeof target) => {
        const receipts = base.map(row => ({ ...row, definition }));
        const results = courseResultBases(receipts, [definition]);
        const aggregateRows = aggregateCourseQuestions(results.questions, [definition]);
        if (definition.id === target.id && (results.sourcePendingReceipts || results.questions.some(question => !question.configurationReady || [question.pre, question.post].some(base => base.invalid || base.configurationPending || base.zeroMaximum)) || aggregateRows.some(row => row.issue))) reasons.push("La versión de destino contiene puntuaciones, respuestas o ponderaciones pendientes de revisión");
        return aggregateRows.filter(row => row.level === "index" || row.level === "category").map(row => ({ level: row.level, category: row.category, pre: row.pre, post: row.post, change: row.change, issue: row.issue }));
      };
      const before = aggregate(source), after = aggregate(target);
      const targetResults = courseResultBases(base.map(row => ({ ...row, definition: target })), [target]);
      const targetIndex = aggregateCourseQuestions(targetResults.questions, [target]).find(row => row.level === "index");
      const weights = (items: { key: string; weight: number }[]) => [...items].sort((a, b) => a.key.localeCompare(b.key)).map(item => [item.key, Math.round(item.weight * 1e8) / 1e8]);
      const warnings = targetIndex?.pre !== null && targetIndex?.post !== null && targetIndex && JSON.stringify(weights(targetIndex.preEffectiveWeights)) !== JSON.stringify(weights(targetIndex.postEffectiveWeights)) ? ["El índice Pre y Post utiliza categorías o pesos diferentes; su cambio puede no ser comparable."] : [];
      const previewHash = courseVersionFingerprint(course, source, target, rows);
      previews.push({ previewHash, courseId, name: course.name, school: course.school, revision: course.revision, status: course.status, sourceVersion: source.version, targetVersion: target.version, responses: rows.length, excluded: compatibility.excluded, added: compatibility.added, textChanges: compatibility.textChanges, warnings, compatible: reasons.length === 0, reasons: [...new Set(reasons)], before, after });
    }
    return { targetDefinitionId: target.id, previews };
  }, { isolationLevel: "RepeatableRead", timeout: 30000 });
}

export async function listCourseVersionCandidates(formId: string, userId: string) {
  const { actor, scope } = await access(userId);
  if (actor.role !== "SYSTEM_ADMIN") throw fail("Solo el administrador del sistema puede actualizar versiones de cursos", 403);
  const versions = await prisma.surveyDefinition.findMany({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { jotformFormId: formId, instrumentKind: "LEARNING", configurationVersion: 4 }] }, select: { id: true, version: true, siteId: true, site: { select: { name: true } } }, orderBy: { version: "desc" } });
  const latest = versions[0];
  if (!latest) return { versions, courses: [] };
  const courses = await prisma.courseEdition.findMany({ where: { ...courseWhere(scope), primaryDefinition: { jotformFormId: formId, version: { lt: latest.version } } }, select: { id: true, name: true, school: true, siteId: true, revision: true, status: true, primaryDefinition: { select: { version: true } } }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 2001 });
  if (courses.length > 2000) throw fail("Hay demasiados cursos para consultar a la vez; contacta a soporte", 400);
  return { versions, courses: courses.map(course => ({ id: course.id, name: course.name, school: course.school, siteId: course.siteId, revision: course.revision, status: course.status, version: course.primaryDefinition.version })) };
}

function courseVersionFingerprint(course: { id: string; revision: number; status: string }, source: unknown, target: unknown, rows: { id: string; contextRevision: number; surveyDefinitionId: string | null; surveyMoment: string; reviewExcluded: boolean; rawJsonData: unknown; courseMembership: { applicationId: string } | null }[]) {
  return createHash("sha256").update(JSON.stringify({ course, source, target, rows: rows.map(row => [row.id, row.contextRevision, row.surveyDefinitionId, row.surveyMoment, row.reviewExcluded, row.rawJsonData, row.courseMembership?.applicationId]) })).digest("hex");
}

export async function updateCourseVersion(courseId: string, input: unknown, userId: string) {
  const data = z.object({ targetDefinitionId: z.string().uuid(), expectedRevision: z.number().int().nonnegative(), previewHash: z.string().regex(/^[a-f0-9]{64}$/), reason: z.string().trim().min(5).max(1000) }).strict().parse(input);
  const { actor, scope } = await access(userId);
  if (actor.role !== "SYSTEM_ADMIN") throw fail("Solo el administrador del sistema puede actualizar versiones de cursos", 403);
  try { return await prisma.$transaction(async tx => {
    const course = await readCourse(courseId, scope, tx);
    const source = await tx.surveyDefinition.findUniqueOrThrow({ where: { id: course.primaryDefinitionId }, include: { questions: { include: { weight: { select: { factor: true } } }, orderBy: { id: "asc" } } } });
    const target = await tx.surveyDefinition.findFirst({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { id: data.targetDefinitionId, jotformFormId: source.jotformFormId, siteId: course.siteId, instrumentKind: "LEARNING", configurationVersion: 4, version: { gt: source.version } }] }, include: { questions: { include: { weight: { select: { factor: true } } }, orderBy: { id: "asc" } } } });
    if (!target || source.programName !== target.programName || source.activityName !== target.activityName) throw fail("La versión de destino ya no es compatible con el contexto del curso", 409);
    if (await tx.coursePublication.count({ where: { surveyDefinitionIds: { has: source.id } } })) throw fail("Existe una publicación histórica anterior que requiere revisión", 409);
    if (course.status === "COMPLETED" && !(await tx.courseEditionPublication.count({ where: { courseId } }))) throw fail("El curso está completado pero no tiene una publicación conservada", 409);
    const allowed = await relations(course, tx);
    const rows = await tx.submission.findMany({ where: { courseMembership: { application: { courseId } }, surveyDefinitionId: source.id }, include: responseInclude, orderBy: { id: "asc" } });
    if (course.revision !== data.expectedRevision || courseVersionFingerprint(course, source, target, rows) !== data.previewHash) throw fail("El curso cambió desde la vista previa; vuelve a compararlo", 409);
    const compatibility = inspectCourseVersion(source, target, rows);
    const otherVersions = await tx.submission.count({ where: { courseMembership: { application: { courseId } }, surveyDefinition: { instrumentKind: "LEARNING", id: { not: source.id } } } });
    if (!compatibility.compatible || otherVersions || rows.some(row => responseDto(course, row, allowed).issues.some(issue => issue !== "Respuesta excluida"))) throw fail("El curso tiene incompatibilidades o respuestas pendientes de revisión", 409);
    const nextReceipts = rows.map(row => ({ definition: target, rawJsonData: row.rawJsonData, moment: row.surveyMoment, excluded: row.reviewExcluded, contextPending: false }));
    const nextBases = courseResultBases(nextReceipts, [target]);
    const nextAggregates = aggregateCourseQuestions(nextBases.questions, [target]);
    if (nextBases.sourcePendingReceipts || nextBases.questions.some(question => !question.configurationReady || [question.pre, question.post].some(base => base.invalid || base.configurationPending || base.zeroMaximum)) || nextAggregates.some(row => row.issue)) throw fail("La versión de destino contiene puntuaciones, respuestas o ponderaciones pendientes de revisión", 409);
    await tx.$queryRaw`SELECT "id" FROM "survey_definitions" WHERE "id" = ${course.primaryDefinitionId} FOR UPDATE`;
    if (!(await tx.courseEdition.updateMany({ where: { id: course.id, revision: data.expectedRevision, ...courseWhere(scope) }, data: { revision: { increment: 1 } } })).count) throw fail("El curso cambió; vuelve a comparar", 409);
    const targetById = new Map(target.questions.map(question => [question.externalId, question]));
    const previousApplications = new Set<string>();
    for (const row of rows) {
      const parsed = JotformPayloadSchema.parse(row.rawJsonData);
      const expanded = expandMatrixAnswers(parsed.answers, target.questions, parsed.sourceAnswers);
      const app = row.courseMembership!.application;
      const contextKey = createHash("sha256").update(JSON.stringify([target.id, app.date, app.moment])).digest("hex");
      const nextApplication = await tx.courseApplication.upsert({ where: { courseId_contextKey: { courseId, contextKey } }, create: { courseId, contextKey, definitionId: target.id, date: app.date, moment: app.moment }, update: {} });
      if (nextApplication.definitionId !== target.id || nextApplication.date !== app.date || nextApplication.moment !== app.moment) throw fail("La aplicación de destino no coincide", 409);
      if (!(await tx.submission.updateMany({ where: { id: row.id, contextRevision: row.contextRevision, surveyDefinitionId: source.id }, data: { surveyDefinitionId: target.id, contextRevision: { increment: 1 }, responseFingerprint: responseFingerprint(target.id, expanded.answers), status: "PENDIENTE_CONFIGURACION", processedAt: null, processingError: "Envío guardado. Los resultados se calculan desde la edición en Cursos." } })).count) throw fail("Una respuesta cambió; vuelve a comparar el curso", 409);
      await tx.answer.deleteMany({ where: { submissionId: row.id } });
      await tx.aggregatedResult.deleteMany({ where: { submissionId: row.id } });
      const answers = expanded.answers.flatMap(answer => { const question = targetById.get(answer.questionId); return question ? [{ submissionId: row.id, questionId: question.id, value: answer.value === null ? "" : typeof answer.value === "object" ? JSON.stringify(answer.value) : String(answer.value), rawValue: answer.value === null ? Prisma.JsonNull : answer.value }] : []; });
      if (answers.length) await tx.answer.createMany({ data: answers });
      previousApplications.add(app.id);
      await tx.courseMembership.update({ where: { submissionId: row.id }, data: { applicationId: nextApplication.id, contextRevision: row.contextRevision + 1, createdBy: actor.id } });
    }
    await tx.courseApplication.deleteMany({ where: { id: { in: [...previousApplications] }, memberships: { none: {} } } });
    await tx.courseEdition.update({ where: { id: courseId }, data: { primaryDefinitionId: target.id, ...(course.status === "COMPLETED" ? { status: "REVIEWED" } : {}) } });
    await audit(tx, actor, "COURSE_VERSION_UPDATE", courseId, { reason: data.reason, sourceDefinitionId: source.id, sourceVersion: source.version, targetDefinitionId: target.id, targetVersion: target.version, responses: rows.length, reopenedPublished: course.status === "COMPLETED", previousRevision: data.expectedRevision, previewHash: data.previewHash });
    return { updated: true, revision: data.expectedRevision + 1, responses: rows.length };
  }, { isolationLevel: "Serializable", timeout: 60000 }); }
  catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code)) throw fail("Hubo un cambio simultáneo; vuelve a comparar el curso", 409); throw error; }
}

/** Versions offered from a single course; only the most recent version is offered. */
export async function courseLatestVersions(courseId: string, kindInput: unknown, userId: string) {
 const kind = z.enum(["LEARNING", "CQS"]).parse(kindInput);
 const {actor,scope}=await access(userId);
 if (actor.role !== "SYSTEM_ADMIN") throw fail("Solo el administrador del sistema puede actualizar versiones",403);
 const course = await readCourse(courseId, scope);
 const ids = kind === "LEARNING" ? [course.primaryDefinitionId] : [...await relations(course)];
 const sources = await prisma.surveyDefinition.findMany({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { id: { in: ids }, siteId: course.siteId, instrumentKind: kind }] }, orderBy: { instrumentName: "asc" } });
 const items = await Promise.all(sources.map(async source => {
  const latest = await prisma.surveyDefinition.findFirst({ where: { AND: [scopeToDefinitionWhere(scope) ?? {}, { jotformFormId: source.jotformFormId, siteId: source.siteId, instrumentKind: kind, configurationVersion: 4 }] }, select: { id: true, version: true }, orderBy: { version: "desc" } });
  return { sourceId: source.id, title: source.instrumentName || "Instrumento", formId: source.jotformFormId, currentVersion: source.version, latestId: latest?.id ?? source.id, latestVersion: latest?.version ?? source.version };
 }));
 return { revision: course.revision, status: course.status, instruments: items };
}

/** Update one CQS instrument linked to a course while retaining raw submissions and membership. */
export async function updateCourseCqsVersion(courseId: string, input: unknown, userId: string) {
 const data=z.object({ sourceDefinitionId:z.string().uuid(), targetDefinitionId:z.string().uuid(), expectedRevision:z.number().int().nonnegative(), recommendationConflict: z.enum(["keep_course", "use_new"]).optional() }).strict().parse(input);
 const {actor,scope}=await access(userId);
 if(actor.role !== "SYSTEM_ADMIN") throw fail("Solo el administrador del sistema puede actualizar versiones",403);
 try { return await prisma.$transaction(async tx => {
  const course=await readCourse(courseId,scope,tx);const allowed=await relations(course,tx);
  if(!allowed.has(data.sourceDefinitionId)) throw fail("El CQS ya no está vinculado al curso",409);
  const include={questions:{include:{weight:{select:{factor:true}}},orderBy:{id:"asc" as const}}};
  const source=await tx.surveyDefinition.findFirst({where:{AND:[scopeToDefinitionWhere(scope) ?? {},{id:data.sourceDefinitionId,siteId:course.siteId,instrumentKind:"CQS"}]},include});
  if(!source)throw fail("El instrumento CQS no está disponible",404);
  const target=await tx.surveyDefinition.findFirst({where:{AND:[scopeToDefinitionWhere(scope) ?? {},{id:data.targetDefinitionId,jotformFormId:source.jotformFormId,siteId:course.siteId,instrumentKind:"CQS",configurationVersion:4,version:{gt:source.version}}]},include});
  const latest=await tx.surveyDefinition.findFirst({where:{jotformFormId:source.jotformFormId,siteId:course.siteId,instrumentKind:"CQS",configurationVersion:4},orderBy:{version:"desc"},select:{id:true}});
  if(!target || latest?.id!==target.id) throw fail("La versión de destino cambió; vuelve a consultar",409);
  const oldMapping=CqsMappingSchema.safeParse(source.cqsMapping),newMapping=CqsMappingSchema.safeParse(target.cqsMapping);
  if(!oldMapping.success || !newMapping.success || cqsMappingIssues(newMapping.data,target.questions.map(q=>q.externalId)).length) throw fail("Revisa los identificadores y asignaciones de la nueva versión CQS",409);
  if(oldMapping.data.groupQuestion!==newMapping.data.groupQuestion || (oldMapping.data.activityQuestion ?? "") !== (newMapping.data.activityQuestion ?? "")) throw fail("Cambió el identificador de grupo o actividad; revisa la asociación antes de actualizar",409);
  if(source.programName!==target.programName) throw fail("Cambió el programa del instrumento; revisa la asociación",409);
  const targetQuestions=new Map(target.questions.map(question=>[question.externalId,question]));
  for(const question of source.questions){const next=targetQuestions.get(question.externalId);if(!next)throw fail(`La pregunta «${question.text}» no existe en la nueva versión`,409);const oldMatrix=(question.sourceContext as {matrix?:unknown}|null)?.matrix ?? null;const newMatrix=(next.sourceContext as {matrix?:unknown}|null)?.matrix ?? null;if(question.type!==next.type || JSON.stringify(question.options)!==JSON.stringify(next.options) || JSON.stringify(oldMatrix)!==JSON.stringify(newMatrix))throw fail(`Cambió el tipo, las opciones o la matriz de «${question.text}»; revisa la versión`,409);}
  const rows=await tx.submission.findMany({where:{surveyDefinitionId:source.id,courseMembership:{application:{courseId}}},include:responseInclude,orderBy:{id:"asc"}});
  if(!rows.length)throw fail("El CQS no tiene respuestas vinculadas en este curso",409);
  if(course.status === "COMPLETED" && !(await tx.courseEditionPublication.count({where:{courseId}})))throw fail("El curso está completado pero no tiene una publicación conservada",409);
  if(await tx.coursePublication.count({where:{surveyDefinitionIds:{has:source.id}}}))throw fail("Existe una publicación histórica anterior que requiere revisión",409);
  if(rows.some(row=>responseDto(course,row,allowed).issues.some(issue=>issue!=="Respuesta excluida")))throw fail("Hay respuestas con contexto pendiente de revisión",409);
  for(const row of rows){const parsed=JotformPayloadSchema.safeParse(row.rawJsonData);if(!parsed.success || parsed.data.unresolvedAnswers?.length)throw fail("Hay respuestas originales que requieren revisión",409);if(expandMatrixAnswers(parsed.data.answers,target.questions,parsed.data.sourceAnswers).warnings.length)throw fail("Hay respuestas de matriz que requieren revisión",409);}
  const corrections=await tx.cqsResultCorrection.findMany({where:{definitionId:source.id,scopeKey:{in:["*",courseId]}},orderBy:[{updatedAt:"asc"},{scopeKey:"asc"}]});
  const existing=await tx.cqsResultCorrection.findMany({where:{definitionId:target.id,scopeKey:{in:["*",courseId]},questionId:{in:corrections.map(item=>item.questionId)}}});
  if(existing.length)throw fail("La versión nueva ya tiene correcciones para estas preguntas; revisa las reglas antes de actualizar",409);
  const grouped=new Map<string,{ inverse:boolean|null; favorableOptions:Prisma.JsonValue; mappings:Record<string,string> }>();
  for(const correction of corrections){const question=targetQuestions.get(correction.questionId);if(!question)throw fail("Una corrección existente no tiene pregunta en la versión nueva",409);const entry=grouped.get(correction.questionId) ?? {inverse:null,favorableOptions:null,mappings:{}};if(correction.inverse!==null)entry.inverse=correction.inverse;if(Array.isArray(correction.favorableOptions))entry.favorableOptions=correction.favorableOptions; if(correction.responseMappings && typeof correction.responseMappings==="object" && !Array.isArray(correction.responseMappings))for(const [from,to] of Object.entries(correction.responseMappings)){if(typeof to!=="string" || !question.options.includes(to))throw fail("Una corrección existente no coincide con las opciones de la versión nueva",409);entry.mappings[from]=to;}if(Array.isArray(entry.favorableOptions) && entry.favorableOptions.some(value=>typeof value!=="string" || !question.options.includes(value)))throw fail("Una respuesta favorable existente no coincide con la versión nueva",409);grouped.set(correction.questionId,entry);}
  for(const [questionId,entry] of grouped){const targetRule=newMapping.data.reportUses?.find(item=>item.questionId===questionId);if(!targetRule)throw fail("Una corrección existente no tiene un uso configurado en la versión nueva",409);if(entry.inverse!==null && targetRule.inverse!==undefined && entry.inverse!==targetRule.inverse)throw fail("La dirección de una escala cambió y tiene una corrección existente; revisa ambas reglas",409);if(Array.isArray(entry.favorableOptions) && targetRule.favorableOptions!==undefined && JSON.stringify([...entry.favorableOptions].sort())!==JSON.stringify([...targetRule.favorableOptions].sort())) { if(!data.recommendationConflict) throw Object.assign(fail("La recomendación cambió y tiene una corrección existente; revisa ambas reglas",409), { code: "CQS_RECOMMENDATION_CONFLICT", details: { questionId, question: targetQuestions.get(questionId)?.text ?? questionId, current: entry.favorableOptions, incoming: targetRule.favorableOptions } }); if(data.recommendationConflict === "use_new") entry.favorableOptions = null; }}
  await tx.$queryRaw`SELECT "id" FROM "survey_definitions" WHERE "id" = ${course.primaryDefinitionId} FOR UPDATE`;
  if(!(await tx.courseEdition.updateMany({where:{id:courseId,revision:data.expectedRevision,...courseWhere(scope)},data:{revision:{increment:1},...(course.status==="COMPLETED"?{status:"REVIEWED"}:{})}})).count)throw fail("El curso cambió; vuelve a consultar",409);
  await tx.courseComplement.upsert({where:{courseId_definitionId:{courseId,definitionId:target.id}},create:{courseId,definitionId:target.id,createdBy:actor.id},update:{}});
  for(const [questionId,entry] of grouped)await tx.cqsResultCorrection.create({data:{definitionId:target.id,scopeKey:courseId,questionId,responseMappings:entry.mappings as Prisma.InputJsonValue,...(entry.inverse!==null?{inverse:entry.inverse}:{}),...(entry.favorableOptions!==null?{favorableOptions:entry.favorableOptions as Prisma.InputJsonValue}:{}),updatedBy:actor.id}});
  const previousApplications=new Set<string>();
  for(const row of rows){const parsed=JotformPayloadSchema.parse(row.rawJsonData);const expanded=expandMatrixAnswers(parsed.answers,target.questions,parsed.sourceAnswers);const app=row.courseMembership!.application;const contextKey=createHash("sha256").update(JSON.stringify([target.id,app.date,app.moment])).digest("hex");const nextApp=await tx.courseApplication.upsert({where:{courseId_contextKey:{courseId,contextKey}},create:{courseId,contextKey,definitionId:target.id,date:app.date,moment:app.moment},update:{}});if(nextApp.definitionId!==target.id || nextApp.date!==app.date || nextApp.moment!==app.moment)throw fail("La aplicación de destino no coincide",409);
   if(!(await tx.submission.updateMany({where:{id:row.id,contextRevision:row.contextRevision,surveyDefinitionId:source.id},data:{surveyDefinitionId:target.id,contextRevision:{increment:1},responseFingerprint:responseFingerprint(target.id,expanded.answers),status:"PENDIENTE_CONFIGURACION",processedAt:null,processingError:"Envío guardado. Los resultados se calculan desde la edición en Cursos."}})).count)throw fail("Una respuesta cambió; vuelve a consultar",409);
   await tx.answer.deleteMany({where:{submissionId:row.id}});await tx.aggregatedResult.deleteMany({where:{submissionId:row.id}});
   const answers=expanded.answers.flatMap(answer=>{const question=targetQuestions.get(answer.questionId);return question?[{submissionId:row.id,questionId:question.id,value:answer.value===null?"":typeof answer.value==="object"?JSON.stringify(answer.value):String(answer.value),rawValue:answer.value===null?Prisma.JsonNull:answer.value}]:[]});if(answers.length)await tx.answer.createMany({data:answers});
   previousApplications.add(app.id);await tx.courseMembership.update({where:{submissionId:row.id},data:{applicationId:nextApp.id,contextRevision:row.contextRevision+1,createdBy:actor.id}});
  }
  await tx.courseApplication.deleteMany({where:{id:{in:[...previousApplications]},memberships:{none:{}}}});
  if(!(await tx.submission.count({where:{surveyDefinitionId:source.id,courseMembership:{application:{courseId}}}})))await tx.courseComplement.deleteMany({where:{courseId,definitionId:source.id}});
  for(const row of rows)await groupMigratedCqsInstructors(tx,row.jotformSubmissionId);
  await audit(tx,actor,"COURSE_CQS_VERSION_UPDATE",courseId,{sourceDefinitionId:source.id,sourceVersion:source.version,targetDefinitionId:target.id,targetVersion:target.version,responses:rows.length,correctionsCopied:grouped.size,recommendationConflict:data.recommendationConflict ?? null,reopenedPublished:course.status==="COMPLETED"});
  return {updated:true,revision:data.expectedRevision+1,responses:rows.length};
 },{isolationLevel:"Serializable",timeout:60000});}catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError && ["P2034","P2002"].includes(error.code))throw fail("Hubo un cambio simultáneo; vuelve a consultar el curso",409);throw error;}
}
