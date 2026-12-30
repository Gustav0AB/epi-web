import { bulkFollowupVersion } from "./bulk-followup-version.js";
import { createHash } from "node:crypto";
import { migrateAssistantResponses } from "./assistant-migration.service.js";
import { prisma } from "../../db/prisma.js";
import { previewCourseVersionUpdates, updateCourseVersion, updateCourseCqsVersion } from "./course-editions.service.js";
import { reprocessEarlierVersions } from "./version-reprocess.service.js";

const fail = (message: string, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const safeReason = (error: unknown) => error instanceof Error && "statusCode" in error && typeof error.statusCode === "number" && error.statusCode < 500 ? error.message : "No se pudo actualizar; revisa este caso individualmente";
async function authorized(userId: string) {
 const actor = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
 if (actor.role !== "SYSTEM_ADMIN") throw fail("Solo el administrador del sistema puede actualizar un instrumento completo", 403);
 return actor;
}
async function catalog(formId: string) {
 const versions = await prisma.surveyDefinition.findMany({ where: { jotformFormId: formId, configurationVersion: 4 }, select: { id: true, siteId: true, version: true, instrumentKind: true, instrumentName: true }, orderBy: [{ version: "desc" }, { id: "asc" }] });
 if (!versions.length) throw fail("El instrumento no tiene una configuración activa disponible", 404);
 const courses = await prisma.courseEdition.findMany({ where: { OR: [{ primaryDefinition: { jotformFormId: formId } }, { complements: { some: { definition: { jotformFormId: formId } } } }, { applications: { some: { definition: { jotformFormId: formId }, memberships: { some: {} } } } }] }, select: { id: true, name: true, school: true, siteId: true, status: true, revision: true, primaryDefinition: { select: { id: true, jotformFormId: true, version: true, instrumentKind: true } }, complements: { where: { definition: { jotformFormId: formId } }, orderBy: { definitionId: "asc" }, select: { definition: { select: { id: true, version: true, instrumentKind: true } } } }, _count: { select: { publications: true } } }, orderBy: { id: "asc" } });
 const count = await prisma.submission.count({ where: { surveyDefinition: { jotformFormId: formId } } });
 const fingerprint = createHash("sha256").update(JSON.stringify({ versions, courses, responses: count })).digest("hex");
 return { versions, courses, responses: count, fingerprint };
}
export async function bulkInstrumentPreview(formId: string, userId: string) {
 await authorized(userId); const data = await catalog(formId);
 return { instrument: data.versions[0]!.instrumentName || formId, latestVersion: data.versions[0]!.version, fingerprint: data.fingerprint, responses: data.responses, courses: data.courses.length, published: data.courses.filter(course => course.status === "COMPLETED" || course._count.publications > 0).length, coursesWithPublication: data.courses.filter(course => course._count.publications > 0).length };
}
/** Each course is validated and committed separately. Published snapshots are never overwritten. */
export async function bulkInstrumentVersion(formId: string, userId: string, includePublished: boolean, fingerprint: string) {
 await authorized(userId); const data = await catalog(formId);
 if (data.fingerprint !== fingerprint) throw fail("El instrumento o sus cursos cambiaron; revisa el resumen nuevamente", 409);
 const result: { coursesUpdated: number; responsesUpdated: number; skippedPublished: number; issues: { course: string; reason: string }[]; unassigned: { total: number; updated: number; published: number; pending: number; errors: number } | null } = { coursesUpdated: 0, responsesUpdated: 0, skippedPublished: 0, issues: [], unassigned: null };
 for (const initial of data.courses) {
  if ((initial.status === "COMPLETED" || initial._count.publications > 0) && !includePublished) { result.skippedPublished++; continue; }
  try {
   const currentCourse = await prisma.courseEdition.findUniqueOrThrow({ where: { id: initial.id }, select: { status: true, revision: true } });
   if (currentCourse.status !== initial.status || currentCourse.revision !== initial.revision) throw fail("El curso cambió; actualízalo individualmente", 409);
   let updated = false; const name = initial.name || initial.school;
   if (initial.primaryDefinition.jotformFormId === formId && initial.primaryDefinition.instrumentKind === "LEARNING") {
    const target = data.versions.find(version => version.siteId === initial.siteId && version.instrumentKind === "LEARNING");
    if (target && target.version > initial.primaryDefinition.version) {
     const preview = await previewCourseVersionUpdates(formId, { targetDefinitionId: target.id, courseIds: [initial.id] }, userId);
     const item = preview.previews[0]; if (!item?.compatible) throw fail(item?.reasons.join(" · ") || "No se pudo validar el curso", 409);
     const changed = await updateCourseVersion(initial.id, { targetDefinitionId: target.id, expectedRevision: item.revision, previewHash: item.previewHash, reason: "Actualización masiva desde el instrumento" }, userId);
     result.responsesUpdated += changed.responses; updated = true;
    }
   }
   for (const entry of initial.complements) {
    const source = entry.definition; const target = data.versions.find(version => version.siteId === initial.siteId && version.instrumentKind === source.instrumentKind);
    if (!target || target.version <= source.version) continue;
    if (source.instrumentKind !== "CQS" && source.instrumentKind !== "FOLLOW_UP") throw fail("El instrumento complementario requiere actualización individual", 409);
    const current = await prisma.courseEdition.findUniqueOrThrow({ where: { id: initial.id }, select: { revision: true } });
    const changed = source.instrumentKind === "CQS" ? await updateCourseCqsVersion(initial.id, { sourceDefinitionId: source.id, targetDefinitionId: target.id, expectedRevision: current.revision, recommendationConflict: "use_new" }, userId) : await bulkFollowupVersion(initial.id, source.id, target.id, current.revision, userId);
    result.responsesUpdated += changed.responses; updated = true;
   }
   if (updated) result.coursesUpdated++;
  } catch (error) { result.issues.push({ course: initial.name || initial.school, reason: safeReason(error) }); }
 }
 try { if (data.versions.some(version => version.version > 1)) { const unassigned = await reprocessEarlierVersions(formId, userId, { allowEditionSnapshots: includePublished }); result.unassigned = { total: unassigned.total, updated: unassigned.updated, published: unassigned.published, pending: unassigned.pending, errors: unassigned.errors }; } }
 catch (error) { result.issues.push({ course: "Respuestas sin curso", reason: safeReason(error) }); }
 return result;
}

export async function bulkInstrumentRefresh(formId: string, userId: string, includePublished: boolean, fingerprint: string) {
 await authorized(userId); const data = await catalog(formId);
 if (data.fingerprint !== fingerprint) throw fail("El instrumento o sus cursos cambiaron; revisa el resumen nuevamente", 409);
 const allowedPublishedCourseIds = includePublished ? data.courses.filter(course => course.status === "COMPLETED" || course._count.publications > 0).map(course => course.id) : [];
 return migrateAssistantResponses(data.versions[0]!.id, false, { userId, allowedPublishedCourseIds });
}
