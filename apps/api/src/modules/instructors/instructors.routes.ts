import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { apiSuccess, CqsMappingSchema, cqsMappingIssues } from "@epi/shared";
import { cqsProvisional } from "../surveys/cqs-provisional.js";
import { extractCqsObservations } from "../surveys/cqs-extraction.js";
import { courseResultsAnswers } from "../surveys/course-results.js";
import { courseResponseIssues } from "../surveys/course-context.js";
import { responseGroupingContext } from "../surveys/response-context.js";
import { prisma } from "../../db/prisma.js";
import { requireAuth, requireFunctionality, requireRole } from "../../middlewares/auth.middleware.js";
import { allowedSiteIds } from "../../shared/site-scope.js";
import { auditService } from "../audit/audit.service.js";
import { scopeToDefinitionWhere } from "../surveys/surveys.repository.js";

export const instructorsRouter = Router();
const bad = (message: string, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const idSchema = z.string().uuid();
const createSchema = z.object({ name: z.string().trim().min(1).max(160), siteIds: z.array(idSchema).min(1).max(100).refine(ids => new Set(ids).size === ids.length) }).strict();
export function instructorNameKey(name: string) { return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("und"); }
async function scope(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true, organizationId: true, siteIds: true, excludedSurveyDefinitionIds: true } });
  const siteIds = await allowedSiteIds({ role: user.role.toLowerCase(), organizationId: user.organizationId, siteIds: user.siteIds });
  return { siteIds, organizationId: user.organizationId, excludedSurveyDefinitionIds: user.excludedSurveyDefinitionIds };
}

instructorsRouter.get("/", requireAuth, requireFunctionality("surveys"), async (req, res, next) => {
  try {
    const access = await scope(req.user!.sub);
    const sites = access.siteIds === undefined ? {} : { siteId: { in: access.siteIds } };
    const rows = await prisma.instructor.findMany({ where: { isActive: true, sites: { some: sites } }, orderBy: { name: "asc" }, select: { id: true, name: true, isActive: true, organizationId: true,
      sites: { where: sites, select: { site: { select: { id: true, name: true } } } },
      courses: { where: { course: { ...(access.siteIds === undefined ? {} : { siteId: { in: access.siteIds } }), primaryDefinition: scopeToDefinitionWhere(access) ?? {} } }, select: { course: { select: { id: true, name: true, school: true, siteId: true } } } },
    } });
    res.json(apiSuccess(rows.map(row => ({ ...row, sites: row.sites.map(item => item.site), courses: row.courses.map(item => item.course) }))));
  } catch (error) { next(error); }
});

// Read the filter choices from CQS responses, including those not yet assigned to a course.
instructorsRouter.get("/cqs-options", requireAuth, requireFunctionality("surveys"), async (req, res, next) => {
  try {
    const access = await scope(req.user!.sub);
    const definitions = await prisma.surveyDefinition.findMany({
      where: { AND: [scopeToDefinitionWhere(access) ?? {}, { instrumentKind: "CQS" }] },
      include: { questions: { include: { weight: { select: { factor: true } } } }, site: { select: { id: true, name: true, organizationId: true } }, submissions: { where: { isDuplicate: false, reviewExcluded: false }, select: { rawJsonData: true, reviewSchool: true, reviewDate: true, reviewActivity: true, reviewGender: true, reviewAge: true, courseMembership: { select: { application: { select: { date: true, course: { select: { id: true, primaryDefinitionId: true, siteId: true } } } } } } } } },
      orderBy: { version: "desc" },
    });
    const instruments = new Map<string, { id: string; name: string }>();
    const observations = new Map<string, { name: string; group: string; siteId: string; formId: string; date: string | null; courseId: string | null; instructorId: string | null }>();
    const identities = await prisma.cqsInstructorIdentity.findMany({ where: { course: { ...(access.siteIds === undefined ? {} : { siteId: { in: access.siteIds } }), primaryDefinition: scopeToDefinitionWhere(access) ?? {} } }, select: { courseId: true, nameKey: true, instructorId: true } });
    const identityMap = new Map(identities.map(item => [JSON.stringify([item.courseId, item.nameKey]), item.instructorId]));
    const visibleInstructors = await prisma.instructor.findMany({ where: { isActive: true, sites: { some: access.siteIds === undefined ? {} : { siteId: { in: access.siteIds } } } }, select: { id: true, name: true, organizationId: true, nameKey: true, sites: { select: { siteId: true } } } });
    const directMap = new Map(visibleInstructors.map(item => [JSON.stringify([item.organizationId, item.nameKey]), item.id]));
    const nameById = new Map(visibleInstructors.map(item => [item.id, item]));
    const aliases = await prisma.instructorAlias.findMany({ where: { instructorId: { in: visibleInstructors.map(item => item.id) } }, select: { organizationId: true, nameKey: true, instructorId: true } });
    const aliasMap = new Map(aliases.map(item => [JSON.stringify([item.organizationId, item.nameKey]), item.instructorId]));
    for (const definition of definitions) {
      if (!instruments.has(definition.jotformFormId)) instruments.set(definition.jotformFormId, { id: definition.jotformFormId, name: definition.instrumentName || definition.jotformFormId });
      const mapping = CqsMappingSchema.safeParse(definition.cqsMapping);
      if (!mapping.success) continue;
      for (const submission of definition.submissions) {
        const answers = courseResultsAnswers(submission.rawJsonData, definition);
        if (!answers) continue;
        const linkedCourse = submission.courseMembership?.application.course;
        const courseId = linkedCourse && !access.excludedSurveyDefinitionIds.includes(linkedCourse.primaryDefinitionId) && (access.siteIds === undefined || access.siteIds.includes(linkedCourse.siteId)) ? linkedCourse.id : null;
        const date = submission.courseMembership?.application.date ?? responseGroupingContext({ ...submission, surveyDefinition: definition }).date;
        const groupValues = answers.get(mapping.data.groupQuestion) ?? [];
        const group = groupValues.length === 1 && typeof groupValues[0] === "string" ? groupValues[0].trim() : "";
        for (const slot of mapping.data.instructors) {
          if (!slot.nameQuestion) continue;
          const values = answers.get(slot.nameQuestion) ?? [];
          if (values.length !== 1 || typeof values[0] !== "string" || !values[0].trim()) continue;
          const sourceName = values[0].trim();
          const aliasId = definition.site.organizationId ? (aliasMap.get(JSON.stringify([definition.site.organizationId, instructorNameKey(sourceName)])) ?? directMap.get(JSON.stringify([definition.site.organizationId, instructorNameKey(sourceName)]))) : undefined;
          const aliasInstructor = aliasId ? nameById.get(aliasId) : undefined;
          const instructorId = courseId ? identityMap.get(JSON.stringify([courseId, instructorNameKey(sourceName)])) ?? null : aliasInstructor?.sites.some(site => site.siteId === definition.siteId) ? aliasId! : null;
          const name = instructorId ? nameById.get(instructorId)?.name ?? sourceName : sourceName;
          const item = { name, group, siteId: definition.siteId, formId: definition.jotformFormId, date, courseId, instructorId };
          observations.set(JSON.stringify([instructorNameKey(sourceName), group, item.siteId, item.formId, date, courseId]), item);
        }
      }
    }
    res.json(apiSuccess({ instruments: [...instruments.values()].sort((a, b) => a.name.localeCompare(b.name)), observations: [...observations.values()] }));
  } catch (error) { next(error); }
});

/** Consolidate identities and keep previous source names as aliases. */
instructorsRouter.post("/merge", requireAuth, requireRole("system_admin", "org_admin"), async (req, res, next) => {
 try {
  const rawName = z.object({ name: z.string().trim().min(1).max(160), siteId: idSchema }).strict();
  const input = z.object({ targetId: idSchema.optional(), targetName: rawName.optional(), sourceIds: z.array(idSchema).max(50).default([]).refine(ids => new Set(ids).size === ids.length), sourceNames: z.array(rawName).max(50).default([]) }).strict().parse(req.body);
  if (!!input.targetId === !!input.targetName || input.sourceIds.length + input.sourceNames.length < 1 || input.sourceIds.length + input.sourceNames.length > 50 || input.targetId && input.sourceIds.includes(input.targetId)) throw bad("Selecciona un nombre principal y al menos otro nombre diferente.");
  const access = await scope(req.user!.sub);
  const raw = [...(input.targetName ? [input.targetName] : []), ...input.sourceNames];
  const rawKeys = raw.map(item => JSON.stringify([item.siteId, instructorNameKey(item.name)]));
  if (new Set(rawKeys).size !== rawKeys.length) throw bad("No selecciones el mismo nombre más de una vez.");
  if (access.siteIds && raw.some(item => !access.siteIds!.includes(item.siteId))) throw bad("Sitio fuera de tu alcance.", 403);
  const rawSites = await prisma.site.findMany({ where: { id: { in: raw.map(item => item.siteId) }, isActive: true }, select: { id: true, organizationId: true } });
  if (raw.some(item => !rawSites.some(site => site.id === item.siteId && site.organizationId))) throw bad("Un sitio ya no está disponible.", 409);
  if (raw.length) {
    const defs = await prisma.surveyDefinition.findMany({ where: { AND: [scopeToDefinitionWhere(access) ?? {}, { instrumentKind: "CQS", siteId: { in: raw.map(item => item.siteId) } }] }, include: { questions: { include: { weight: { select: { factor: true } } } }, submissions: { where: { courseMembership: null, isDuplicate: false, reviewExcluded: false }, select: { rawJsonData: true } } } });
    const observed = new Set<string>();
    for (const definition of defs) {
      const mapping = CqsMappingSchema.safeParse(definition.cqsMapping); if (!mapping.success) continue;
      for (const submission of definition.submissions) {
        const answers = courseResultsAnswers(submission.rawJsonData, definition); if (!answers) continue;
        for (const slot of mapping.data.instructors) { if (!slot.nameQuestion) continue; const values = answers.get(slot.nameQuestion) ?? []; if (values.length === 1 && typeof values[0] === "string" && values[0].trim()) observed.add(JSON.stringify([definition.siteId, instructorNameKey(values[0])])); }
      }
    }
    if (rawKeys.some(key => !observed.has(key))) throw bad("Un nombre ya no aparece en respuestas CQS disponibles; recarga la lista.", 409);
  }
  const ids = [...(input.targetId ? [input.targetId] : []), ...input.sourceIds];
  const result=await prisma.$transaction(async tx=>{
   if (ids.length) await tx.$queryRaw`SELECT "id" FROM "instructors" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`;
   const people=await tx.instructor.findMany({where:{id:{in:ids}},include:{sites:true,courses:{include:{course:{select:{siteId:true,primaryDefinitionId:true,complements:{select:{definitionId:true}}}}}}}});
   if(people.length!==ids.length || people.some(person=>!person.isActive))throw bad("Un instructor ya no está disponible; recarga la lista.",409);
   let target = people.find(person => person.id === input.targetId);
   if (input.targetName) {
    const org = rawSites.find(site => site.id === input.targetName!.siteId)!.organizationId!;
    const key = instructorNameKey(input.targetName.name);
    const existing = await tx.instructor.findUnique({ where: { organizationId_nameKey: { organizationId: org, nameKey: key } }, include: { sites: true, courses: { include: { course: { select: { siteId: true, primaryDefinitionId: true, complements: { select: { definitionId: true } } } } } } } });
    const alias = await tx.instructorAlias.findUnique({ where: { organizationId_nameKey: { organizationId: org, nameKey: key } } });
    if (existing || alias) throw bad("Este nombre ya está asociado a un instructor; recarga y selecciónalo de la lista.", 409);
    target = await tx.instructor.create({ data: { name: input.targetName.name.normalize("NFKC").replace(/\s+/g, " "), nameKey: key, organizationId: org, sites: { create: { siteId: input.targetName.siteId } } }, include: { sites: true, courses: { include: { course: { select: { siteId: true, primaryDefinitionId: true, complements: { select: { definitionId: true } } } } } } } });
   }
   if (!target) throw bad("El instructor principal ya no está disponible.", 409);
   const sources=people.filter(person=>person.id!==target!.id);
   if (rawSites.some(site => site.organizationId !== target!.organizationId)) throw bad("Los instructores deben pertenecer a la misma organización.", 403);
   if(people.some(person=>person.organizationId!==target.organizationId) || access.siteIds!==undefined && target.organizationId!==access.organizationId)throw bad("Los instructores deben pertenecer a la misma organización.",403);
   if(access.siteIds!==undefined && people.some(person=>person.sites.some(site=>!access.siteIds!.includes(site.siteId)) || person.courses.some(link=>!access.siteIds!.includes(link.course.siteId) || access.excludedSurveyDefinitionIds.includes(link.course.primaryDefinitionId) || link.course.complements.some(item=>access.excludedSurveyDefinitionIds.includes(item.definitionId)))))throw bad("No tienes acceso a todos los sitios o cursos de los instructores seleccionados.",403);
   const sourceAliasConflicts=await tx.instructorAlias.findMany({where:{organizationId:target.organizationId,nameKey:{in:sources.map(person=>person.nameKey)},instructorId:{notIn:ids}}});
   if(sourceAliasConflicts.length)throw bad("Un nombre ya está asociado a otro instructor; revisa las coincidencias.",409);
   for(const source of sources){
    for(const site of source.sites)await tx.instructorSite.upsert({where:{instructorId_siteId:{instructorId:target.id,siteId:site.siteId}},create:{instructorId:target.id,siteId:site.siteId},update:{}});
    for(const link of source.courses)await tx.courseInstructor.upsert({where:{instructorId_courseId:{instructorId:target.id,courseId:link.courseId}},create:{instructorId:target.id,courseId:link.courseId,createdBy:req.user!.sub},update:{}});
    await tx.cqsInstructorIdentity.updateMany({where:{instructorId:source.id},data:{instructorId:target.id}});
    await tx.instructorAlias.updateMany({where:{instructorId:source.id},data:{instructorId:target.id}});
    await tx.instructorAlias.upsert({where:{organizationId_nameKey:{organizationId:target.organizationId,nameKey:source.nameKey}},create:{organizationId:target.organizationId,nameKey:source.nameKey,instructorId:target.id,originalInstructorId:source.id},update:{instructorId:target.id}});
    await tx.courseInstructor.deleteMany({where:{instructorId:source.id}});await tx.instructorSite.deleteMany({where:{instructorId:source.id}});
    await tx.instructor.update({where:{id:source.id},data:{isActive:false}});
   }
   for (const item of input.sourceNames) {
    const key = instructorNameKey(item.name);
    const existing = await tx.instructor.findUnique({ where: { organizationId_nameKey: { organizationId: target.organizationId, nameKey: key } } });
    const alias = await tx.instructorAlias.findUnique({ where: { organizationId_nameKey: { organizationId: target.organizationId, nameKey: key } } });
    if (existing && existing.id !== target.id || alias && alias.instructorId !== target.id) throw bad("Un nombre ya está asociado a otro instructor; recarga y selecciónalo de la lista.", 409);
    await tx.instructorSite.upsert({ where: { instructorId_siteId: { instructorId: target.id, siteId: item.siteId } }, create: { instructorId: target.id, siteId: item.siteId }, update: {} });
    if (key !== target.nameKey) await tx.instructorAlias.upsert({ where: { organizationId_nameKey: { organizationId: target.organizationId, nameKey: key } }, create: { organizationId: target.organizationId, nameKey: key, instructorId: target.id, originalInstructorId: target.id }, update: {} });
   }
   await tx.auditLog.create({data:{actorId:req.user!.sub,actorUsername:req.user!.username,actorRole:req.user!.role,actorOrganizationId:req.user!.organizationId,action:"INSTRUCTORS_MERGE",targetType:"Instructor",targetId:target.id,metadata:{targetName:target.name,merged:[...sources.map(person=>({id:person.id,name:person.name})),...input.sourceNames.map(item=>({name:item.name,siteId:item.siteId}))]}}});
   return {id:target.id,name:target.name,merged:sources.length + input.sourceNames.length};
  },{isolationLevel:"Serializable",timeout:60000});
  res.json(apiSuccess(result));
 }catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError && ["P2002","P2034"].includes(error.code))next(bad("Los instructores cambiaron; recarga antes de agrupar.",409));else next(error)}
});

instructorsRouter.post("/", requireAuth, requireRole("system_admin", "org_admin"), async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body); if (!parsed.success) throw bad("Indica un nombre y al menos un sitio válido.");
    const { siteIds, name: inputName } = parsed.data; const access = await scope(req.user!.sub);
    if (access.siteIds && siteIds.some(id => !access.siteIds!.includes(id))) throw bad("Sitio fuera de tu alcance.", 403);
    const sites = await prisma.site.findMany({ where: { id: { in: siteIds }, isActive: true }, select: { id: true, organizationId: true } });
    const organizationId = sites[0]?.organizationId;
    if (!organizationId || sites.length !== siteIds.length || sites.some(site => site.organizationId !== organizationId) || access.siteIds !== undefined && organizationId !== access.organizationId) throw bad("Los sitios deben estar activos y pertenecer a la misma organización.");
    const name = inputName.normalize("NFKC").replace(/\s+/g, " "); const nameKey = instructorNameKey(name);
    const exists = await prisma.instructor.findUnique({ where: { organizationId_nameKey: { organizationId, nameKey } }, select: { id: true } });
    if (exists) throw bad("Ya existe un instructor con ese nombre en la organización; revísalo antes de crear otro.", 409);
    const saved = await prisma.instructor.create({ data: { name, nameKey, organizationId, sites: { create: siteIds.map(siteId => ({ siteId })) } }, select: { id: true, name: true } });
    await auditService.record(req.user!, "INSTRUCTOR_CREATE", { type: "Instructor", id: saved.id }, { name: saved.name, siteIds });
    res.status(201).json(apiSuccess(saved));
  } catch (error) { if (typeof error === "object" && error && "code" in error && error.code === "P2002") next(bad("Ya existe un instructor con ese nombre en la organización.", 409)); else next(error); }
});

instructorsRouter.post("/:id/courses/:courseId", requireAuth, requireRole("system_admin", "org_admin"), async (req, res, next) => {
  try {
    const parsedInstructor = idSchema.safeParse(req.params.id); const parsedCourse = idSchema.safeParse(req.params.courseId); if (!parsedInstructor.success || !parsedCourse.success) throw bad("Identificadores inválidos."); const instructorId = parsedInstructor.data; const courseId = parsedCourse.data; const access = await scope(req.user!.sub);
    const course = await prisma.courseEdition.findFirst({ where: { id: courseId, status: { in: ["REVIEWED", "COMPLETED"] }, ...(access.siteIds === undefined ? {} : { siteId: { in: access.siteIds } }), primaryDefinition: scopeToDefinitionWhere(access) ?? {} }, select: { id: true, name: true, siteId: true, site: { select: { organizationId: true } } } });
    if (!course) throw bad("Curso revisado o completado no disponible.", 404);
    const instructor = await prisma.instructor.findFirst({ where: { id: instructorId, organizationId: course.site.organizationId ?? "", isActive: true, sites: { some: { siteId: course.siteId } } }, select: { id: true, name: true } });
    if (!instructor) throw bad("El instructor no pertenece al sitio del curso.", 404);
    const created = await prisma.courseInstructor.createMany({ data: [{ instructorId, courseId, createdBy: req.user!.sub }], skipDuplicates: true });
    if (created.count) await auditService.record(req.user!, "INSTRUCTOR_COURSE_LINK", { type: "Instructor", id: instructorId }, { name: instructor.name, courseId, courseName: course.name });
    res.json(apiSuccess({ linked: true, created: created.count === 1 }));
  } catch (error) { next(error); }
});


const confirmSchema = z.object({ sourceName: z.string().trim().min(1).max(200) }).strict();
async function scopedCqsObservations(courseId: string, access: Awaited<ReturnType<typeof scope>>) {
  const course = await prisma.courseEdition.findFirst({ where: { id: courseId, ...(access.siteIds === undefined ? {} : { siteId: { in: access.siteIds } }), primaryDefinition: scopeToDefinitionWhere(access) ?? {} }, include: { primaryDefinition: { select: { programName: true } }, complements: { select: { definitionId: true } } } });
  if (!course) throw bad("Curso no disponible.", 404);
  const allowed = new Set(course.complements.map(item => item.definitionId));
  const rows = await prisma.submission.findMany({ where: { courseMembership: { application: { courseId } }, surveyDefinition: { AND: [scopeToDefinitionWhere(access) ?? {}, { id: { in: [...allowed] }, instrumentKind: "CQS" }] } }, include: { surveyDefinition: { include: { questions: { include: { weight: { select: { factor: true } } } } } }, courseMembership: { include: { application: true } } }, orderBy: { id: "asc" } });
  const entries: { submissionId: string; date: string; name: string; group: string; participantType: string; definitionId: string; formId: string; version: number; reportUses: { questionId: string; use: string; inverse?: boolean | undefined }[]; answers: { questionId: string; values: unknown[] }[]; questions: { externalId: string; text: string; type: string; options: string[] }[] }[] = [];
  let needsReview = 0;
  for (const row of rows) {
    const definition = row.surveyDefinition;
    if (!definition) { needsReview++; continue; }
    const mapping = CqsMappingSchema.safeParse(definition.cqsMapping);
    if (!mapping.success || cqsMappingIssues(mapping.data, definition.questions.map(question => question.externalId)).length) { needsReview++; continue; }
    const context = responseGroupingContext(row);
    const issues = courseResponseIssues({ ...course, programName: course.primaryDefinition.programName }, { definitionId: definition.id, siteId: definition.siteId, programName: definition.programName, kind: definition.instrumentKind, moment: row.surveyMoment, excluded: row.reviewExcluded, linkedCourseId: row.courseMembership?.application.courseId ?? null, context }, allowed);
    const result = extractCqsObservations(definition, [{ definition, rawJsonData: row.rawJsonData, moment: row.surveyMoment, excluded: row.reviewExcluded, contextPending: issues.some(issue => issue !== "Respuesta excluida") }], mapping.data);
    needsReview += result.review.contextPending + result.review.invalidSource + result.review.missingIdentifiers + result.review.ambiguousInstructor + result.review.wrongMoment;
    for (const observation of result.observations) for (const instructor of observation.instructors) entries.push({ submissionId: row.id, date: row.courseMembership!.application.date, name: instructor.name, group: observation.group, participantType: observation.participantType, definitionId: definition.id, formId: definition.jotformFormId, version: definition.version, reportUses: mapping.data.reportUses ?? [], answers: instructor.answers, questions: definition.questions });
  }
  return { course, entries, needsReview };
}

instructorsRouter.get("/:id/courses/:courseId/cqs-candidates", requireAuth, requireRole("system_admin", "org_admin"), async (req, res, next) => {
  try {
    const instructorId = idSchema.safeParse(req.params.id), courseId = idSchema.safeParse(req.params.courseId);
    if (!instructorId.success || !courseId.success) throw bad("Identificadores inválidos.");
    const access = await scope(req.user!.sub); const { course, entries, needsReview } = await scopedCqsObservations(courseId.data, access);
    const link = await prisma.courseInstructor.findUnique({ where: { instructorId_courseId: { instructorId: instructorId.data, courseId: course.id } }, include: { instructor: true } });
    if (!link || !link.instructor.isActive || link.instructor.organizationId !== access.organizationId && access.siteIds !== undefined) throw bad("Instructor no vinculado al curso.", 404);
    const identities = await prisma.cqsInstructorIdentity.findMany({ where: { courseId: course.id }, select: { nameKey: true, instructorId: true } });
    const names = new Map<string, { name: string; responses: number; instructorId: string | null; exact: boolean }>();
    for (const entry of entries) { const key = instructorNameKey(entry.name); const item = names.get(key); if (item) item.responses++; else names.set(key, { name: entry.name, responses: 1, instructorId: identities.find(identity => identity.nameKey === key)?.instructorId ?? null, exact: key === link.instructor.nameKey }); }
    res.json(apiSuccess({ candidates: [...names.values()], needsReview }));
  } catch (error) { next(error); }
});

instructorsRouter.post("/:id/courses/:courseId/cqs-identities", requireAuth, requireRole("system_admin", "org_admin"), async (req, res, next) => {
  try {
    const instructorId = idSchema.safeParse(req.params.id), courseId = idSchema.safeParse(req.params.courseId), input = confirmSchema.safeParse(req.body);
    if (!instructorId.success || !courseId.success || !input.success) throw bad("Selecciona un nombre detectado válido.");
    const access = await scope(req.user!.sub); const { course, entries } = await scopedCqsObservations(courseId.data, access);
    const link = await prisma.courseInstructor.findUnique({ where: { instructorId_courseId: { instructorId: instructorId.data, courseId: course.id } }, include: { instructor: true } });
    if (!link || !link.instructor.isActive || link.instructor.organizationId !== access.organizationId && access.siteIds !== undefined) throw bad("Instructor no vinculado al curso.", 404);
    const key = instructorNameKey(input.data.sourceName); const observed = entries.find(entry => instructorNameKey(entry.name) === key);
    if (!observed) throw bad("El nombre ya no aparece en respuestas válidas del curso.", 409);
    const existing = await prisma.cqsInstructorIdentity.findUnique({ where: { courseId_nameKey: { courseId: course.id, nameKey: key } } });
    if (existing && existing.instructorId !== instructorId.data) throw bad("Este nombre ya está confirmado para otro instructor.", 409);
    if (!existing) {
      await prisma.cqsInstructorIdentity.create({ data: { courseId: course.id, nameKey: key, sourceName: observed.name, instructorId: instructorId.data, createdBy: req.user!.sub } });
      await auditService.record(req.user!, "CQS_INSTRUCTOR_CONFIRM", { type: "Instructor", id: instructorId.data }, { courseId: course.id, sourceName: observed.name });
    }
    res.json(apiSuccess({ confirmed: true }));
  } catch (error) { if (typeof error === "object" && error && "code" in error && error.code === "P2002") next(bad("La asociación cambió; recarga antes de confirmar.", 409)); else next(error); }
});

instructorsRouter.post("/:id/courses/:courseId/cqs-identities/remove", requireAuth, requireRole("system_admin", "org_admin"), async (req, res, next) => {
  try {
    const instructorId = idSchema.safeParse(req.params.id), courseId = idSchema.safeParse(req.params.courseId), input = confirmSchema.safeParse(req.body);
    if (!instructorId.success || !courseId.success || !input.success) throw bad("Selecciona un nombre válido.");
    const access = await scope(req.user!.sub); const { course } = await scopedCqsObservations(courseId.data, access);
    const link = await prisma.courseInstructor.findUnique({ where: { instructorId_courseId: { instructorId: instructorId.data, courseId: course.id } }, include: { instructor: true } });
    if (!link || !link.instructor.isActive || link.instructor.organizationId !== access.organizationId && access.siteIds !== undefined) throw bad("Instructor no vinculado al curso.", 404);
    const removed = await prisma.cqsInstructorIdentity.deleteMany({ where: { courseId: course.id, instructorId: instructorId.data, nameKey: instructorNameKey(input.data.sourceName) } });
    if (removed.count) await auditService.record(req.user!, "CQS_INSTRUCTOR_REMOVE", { type: "Instructor", id: instructorId.data }, { courseId: course.id, sourceName: input.data.sourceName });
    res.json(apiSuccess({ removed: removed.count > 0 }));
  } catch (error) { next(error); }
});

instructorsRouter.get("/:id/cqs-results", requireAuth, requireFunctionality("surveys"), async (req, res, next) => {
  try {
    const instructorId = idSchema.safeParse(req.params.id); if (!instructorId.success) throw bad("Identificador inválido.");
    const access = await scope(req.user!.sub);
    const instructor = await prisma.instructor.findFirst({ where: { id: instructorId.data, sites: { some: access.siteIds === undefined ? {} : { siteId: { in: access.siteIds } } } }, select: { id: true, name: true } });
    if (!instructor) throw bad("Instructor no disponible.", 404);
    const identities = await prisma.cqsInstructorIdentity.findMany({ where: { instructorId: instructor.id, course: { ...(access.siteIds === undefined ? {} : { siteId: { in: access.siteIds } }), primaryDefinition: scopeToDefinitionWhere(access) ?? {} } }, select: { courseId: true, nameKey: true } });
    const filters = z.object({ courseId: idSchema.optional(), siteId: idSchema.optional(), formId: z.string().trim().max(200).optional(), group: z.string().trim().max(500).optional(), participantType: z.string().trim().max(100).optional(), from: z.string().date().optional(), to: z.string().date().optional() }).strict().refine(value => !value.from || !value.to || value.from <= value.to).safeParse(req.query);
    if (!filters.success) throw bad("Revisa los filtros de fecha, curso y participante.");
    const showComments = req.user!.role === "system_admin" || req.user!.role === "org_admin";
    const results = [];
    for (const courseId of [...new Set(identities.map(item => item.courseId))].filter(id => !filters.data.courseId || filters.data.courseId === id)) {
      const { course, entries, needsReview } = await scopedCqsObservations(courseId, access);
      if (filters.data.siteId && filters.data.siteId !== course.siteId) continue;
      const confirmed = new Set(identities.filter(item => item.courseId === courseId).map(item => item.nameKey));
      const questions = new Map<string, { id: string; text: string; type: string; version: number; answered: number; counts: Record<string, number>; comments: string[]; reportUse: string | null; inverse?: boolean | undefined; options: string[] }>();
      const candidates = entries.filter(entry => confirmed.has(instructorNameKey(entry.name)) && (!filters.data.formId || entry.formId === filters.data.formId) && (!filters.data.group || entry.group === filters.data.group) && (!filters.data.participantType || entry.participantType === filters.data.participantType) && (!filters.data.from || entry.date >= filters.data.from) && (!filters.data.to || entry.date <= filters.data.to));
      if ((filters.data.formId || filters.data.group) && !candidates.length) continue;
      const countsBySubmission = new Map<string, number>();
      for (const entry of candidates) countsBySubmission.set(entry.submissionId, (countsBySubmission.get(entry.submissionId) ?? 0) + 1);
      const duplicated = new Set([...countsBySubmission].filter(([, count]) => count > 1).map(([id]) => id));
      const matching = candidates.filter(entry => !duplicated.has(entry.submissionId));
      for (const entry of matching) for (const answer of entry.answers) {
        const definition = entry.questions.find(question => question.externalId === answer.questionId); if (!definition) continue;
        const key = JSON.stringify([entry.definitionId, answer.questionId]);
        const result = questions.get(key) ?? { id: key, text: definition.text, type: definition.type, version: entry.version, answered: 0, counts: Object.create(null) as Record<string, number>, comments: [], reportUse: entry.reportUses.find(item => item.questionId === answer.questionId)?.use ?? null, inverse: entry.reportUses.find(item => item.questionId === answer.questionId)?.inverse, options: definition.options };
        const value = answer.values.length === 1 && (typeof answer.values[0] === "string" || typeof answer.values[0] === "number") ? String(answer.values[0]).trim() : "";
        if (value && (definition.type === "OPEN_TEXT" || definition.options.includes(value))) { result.answered++; if (definition.type === "OPEN_TEXT") { if (showComments) result.comments.push(value); } else result.counts[value] = (result.counts[value] ?? 0) + 1; }
        questions.set(key, result);
      }
      results.push({ courseId, courseName: course.name, school: course.school, responses: matching.length, needsReview: needsReview + duplicated.size, questions: [...questions.values()].map(question => ({ ...question, proposal: question.reportUse ? cqsProvisional(question.reportUse, question.options.map(value => ({ value, count: question.counts[value] ?? 0 })), { inverse: question.inverse }) : null })) });
    }
    res.json(apiSuccess({ instructor, courses: results, commentsAvailable: showComments }));
  } catch (error) { next(error); }
});

/** Comparable, confirmed instructor results for courses already in the dashboard scope. */
export async function dashboardInstructorRanking(courseIds: string[], userId: string) {
  if (!courseIds.length) return [];
  const access = await scope(userId);
  const identities = await prisma.cqsInstructorIdentity.findMany({ where: { courseId: { in: courseIds }, course: { ...(access.siteIds === undefined ? {} : { siteId: { in: access.siteIds } }), primaryDefinition: scopeToDefinitionWhere(access) ?? {} } }, select: { courseId: true, nameKey: true, instructorId: true, instructor: { select: { id: true, name: true, isActive: true } } } });
  const byInstructor = new Map<string, { name: string; questions: Map<string, { options: string[]; inverse: boolean; counts: Map<string, number>; courses: Set<string> }> }>();
  for (const courseId of [...new Set(identities.map(identity => identity.courseId))]) {
    const { entries } = await scopedCqsObservations(courseId, access);
    const courseIdentities = identities.filter(identity => identity.courseId === courseId && identity.instructor.isActive);
    for (const instructorId of [...new Set(courseIdentities.map(identity => identity.instructorId))]) {
      const names = new Set(courseIdentities.filter(identity => identity.instructorId === instructorId).map(identity => identity.nameKey));
      const candidates = entries.filter(entry => names.has(instructorNameKey(entry.name)));
      const occurrence = new Map<string, number>();
      for (const entry of candidates) occurrence.set(entry.submissionId, (occurrence.get(entry.submissionId) ?? 0) + 1);
      const item = byInstructor.get(instructorId) ?? { name: courseIdentities.find(identity => identity.instructorId === instructorId)!.instructor.name, questions: new Map() };
      for (const entry of candidates.filter(entry => occurrence.get(entry.submissionId) === 1)) for (const answer of entry.answers) {
        if (!entry.reportUses.some(use => use.questionId === answer.questionId && use.use === "instructor_satisfaction")) continue;
        const question = entry.questions.find(question => question.externalId === answer.questionId);
        if (!question || answer.values.length !== 1 || !["string", "number"].includes(typeof answer.values[0])) continue;
        const value = String(answer.values[0]).trim(); if (!question.options.includes(value)) continue;
        const normalize = (value: string) => value.normalize("NFKC").trim().toLocaleLowerCase("und");
        const inverse = entry.reportUses.find(use => use.questionId === answer.questionId)?.inverse ?? true;
        const key = JSON.stringify([normalize(question.text), question.options.map(normalize), inverse]);
        const group = item.questions.get(key) ?? { options: question.options, inverse, counts: new Map<string, number>(), courses: new Set<string>() };
        const canonical = group.options.find((option: string) => normalize(option) === normalize(value)); if (!canonical) continue;
        group.counts.set(canonical, (group.counts.get(canonical) ?? 0) + 1); group.courses.add(courseId); item.questions.set(key, group);
      }
      byInstructor.set(instructorId, item);
    }
  }
  return [...byInstructor].flatMap(([id, instructor]) => {
    const groups = [...instructor.questions.values()]; if (groups.length !== 1) return [];
    const group = groups[0]!; const result = cqsProvisional("instructor_satisfaction", group.options.map(value => ({ value, count: group.counts.get(value) ?? 0 })), { inverse: group.inverse });
    return result && result.total >= 5 && result.percentage !== null ? [{ id, name: instructor.name, value: result.percentage, responses: result.total, courses: group.courses.size }] : [];
  }).sort((a, b) => b.value - a.value || b.responses - a.responses || a.name.localeCompare(b.name));
}
