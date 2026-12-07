import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { surveysService } from "../apps/api/dist/modules/surveys/surveys.service.js";
import { groupMigratedCqsResponse } from "../apps/api/dist/modules/surveys/cqs-auto-link.js";
const prisma = new PrismaClient();
assert.equal(process.env.NODE_ENV, "test");
assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/epi_cqstest_\d+$/);
try {
 const org = await prisma.organization.create({ data: { name: "Organización de prueba" } });
 const site = await prisma.site.create({ data: { name: "Sitio de prueba", organizationId: org.id } });
 const learning = await prisma.surveyDefinition.create({ data: { siteId: site.id, jotformFormId: "learning-test", instrumentKind: "LEARNING", programName: "Visiting", activityName: "Curso", configurationVersion: 4 } });
 const cqs = await prisma.surveyDefinition.create({ data: { siteId: site.id, jotformFormId: "cqs-test", instrumentKind: "CQS", programName: "Visiting", activityName: "Curso", configurationVersion: 4, cqsMapping: { groupQuestion: "group", participantTypeQuestion: "role", instructors: [{ nameQuestion: "instructor", questionIds: ["rating"] }], courseQuestions: [] }, questions: { create: ["group", "role", "instructor", "rating"].map(externalId => ({ externalId, text: externalId, type: "OPEN_TEXT", role: "INFORMATIONAL" })) } } });
 async function course(name, status = "REVIEWED") {
  const row = await prisma.courseEdition.create({ data: { siteId: site.id, primaryDefinitionId: learning.id, name, school: "Escuela", activity: "Curso", createdBy: "test", status } });
  await prisma.courseApplication.create({ data: { courseId: row.id, definitionId: learning.id, contextKey: `pre-${row.id}`, date: "2026-11-22", moment: "PRE" } }); return row;
 }
 async function response(id, group) {
  const saved = await surveysService.ingest({ formID: "cqs-test", submissionID: id, answers: [{ questionId: "group", value: group }, { questionId: "role", value: "Student" }, { questionId: "instructor", value: "Ana" }, { questionId: "rating", value: "Excellent" }] });
  return prisma.submission.findUniqueOrThrow({ where: { id: saved.submissionId } });
 }
 const first = await course("Curso único");
 const exact = await response("exact", "11/22/26 - Escuela");
 assert.equal(exact.surveyMoment, "CQS"); assert.equal(exact.rawJsonData.schoolContext.school, "Escuela");
 assert.equal(await prisma.$transaction(tx => groupMigratedCqsResponse(tx, cqs.id, "exact")), "linked");
 const linked = await prisma.courseMembership.findUniqueOrThrow({ where: { submissionId: exact.id }, include: { application: true } });
 assert.equal(linked.application.courseId, first.id); assert.equal(linked.application.moment, "CQS");
 assert.ok(await prisma.courseComplement.findUnique({ where: { courseId_definitionId: { courseId: first.id, definitionId: cqs.id } } }));
 assert.equal(await prisma.$transaction(tx => groupMigratedCqsResponse(tx, cqs.id, "exact")), "skipped");
 const noDate = await response("no-date", "Escuela");
 assert.equal(await prisma.$transaction(tx => groupMigratedCqsResponse(tx, cqs.id, "no-date")), "review");
 assert.equal(await prisma.courseMembership.findUnique({ where: { submissionId: noDate.id } }), null);
 await course("Curso ambiguo"); const ambiguous = await response("ambiguous", "11/22/26 - Escuela");
 assert.equal(await prisma.$transaction(tx => groupMigratedCqsResponse(tx, cqs.id, "ambiguous")), "review");
 assert.equal(await prisma.courseMembership.findUnique({ where: { submissionId: ambiguous.id } }), null);
 await prisma.courseEdition.updateMany({ where: { siteId: site.id }, data: { status: "COMPLETED" } });
 const published = await response("published-only", "11/22/26 - Escuela");
 assert.equal(await prisma.$transaction(tx => groupMigratedCqsResponse(tx, cqs.id, "published-only")), "review");
 assert.equal(await prisma.courseMembership.findUnique({ where: { submissionId: published.id } }), null);
 const excluded = await response("excluded", "11/22/26 - Escuela");
 await prisma.submission.update({ where: { id: excluded.id }, data: { reviewExcluded: true } });
 assert.equal(await prisma.$transaction(tx => groupMigratedCqsResponse(tx, cqs.id, "excluded")), "skipped");
 assert.equal(await prisma.auditLog.count({ where: { action: "COURSE_CQS_AUTO_LINK" } }), 1);
 console.log("CQS exact match, context, ambiguity, missing date and idempotency passed");
} finally { await prisma.$disconnect(); }
