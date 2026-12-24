import assert from "node:assert/strict";
import type { CourseComplementResultsDto, CourseResultsDto, PrePostBase } from "@epi/shared";
import { aggregatePublishedCourses } from "./published-report-aggregate.js";
import { aggregateSeasonQuality, snapshotSeasonQuality } from "./season-quality.js";

const base = (points: number, maximum: number): PrePostBase => ({
  valid: maximum, blank: 0, nonScorable: 0, invalid: 0, configurationPending: 0,
  zeroMaximum: 0, points, applicableMaximum: maximum,
});
const course = (pre: PrePostBase, post: PrePostBase): CourseResultsDto => ({
  courseId: "course", name: "Curso", school: "Escuela", siteId: "site", activity: "Actividad",
  revision: 1, calculatedAt: "2026-11-01T00:00:00Z", methodology: "approved_pre_post_v1",
  primaryDefinitionId: "definition", coverageThreshold: 80, expectedParticipants: 4,
  expectedParticipantsPre: 4, expectedParticipantsPost: 4, preReceipts: pre.valid, postReceipts: post.valid,
  excludedReceipts: 0, contextPendingReceipts: 0, sourcePendingReceipts: 0, complementaryReceipts: 0,
  unsupportedVersionReceipts: 0, categorySelection: { included: ["A"], excluded: [] },
  distributions: [{ definitionId: "definition", instrument: "Instrumento", version: 1,
    categoryWeights: [{ category: "A", weight: 100 }],
    subcategoryWeights: [{ category: "A", subcategory: "B", weight: 100 }] }],
  questions: [{ id: "q", definitionId: "definition", instrument: "Instrumento", version: 1,
    text: "Pregunta", category: "A", subcategory: "B", factor: 1, maximum: 1,
    configurationReady: true, rule: "Respuesta correcta", options: [], pre, post }],
  aggregates: [], groups: [], pending: [],
});
const first = course(base(1, 1), base(1, 1));
const second = course(base(0, 3), base(2, 3));
assert.match(aggregatePublishedCourses([first]).template.title, /^Actividad - Course Impacts/);
const quality = (courseId: string, favorable: number, total: number): CourseComplementResultsDto => ({
 courseId, courseName: courseId, definitionId: "cqs", instrument: "CQS", version: 1, kind: "CQS", receipts: total, excluded: 0, contextPending: 0, sourcePending: 0, comparison: [], questions: [], pending: [],
 testimonials: [{ submissionId: "private", questionId: "quote", name: "Participant", text: "Private text" }],
 distributions: ["overall_satisfaction", "recommendation", "activity_satisfaction"].map(use => ({ id: use + courseId, text: use, category: null, subcategory: null, answered: total, blank: 0, invalid: 0, options: [{ value: "yes", count: favorable }, { value: "no", count: total - favorable }], reportUse: use, proposal: { favorable, total, percentage: favorable / total * 100, rule: "same rule", provisional: true as const }, comments: ["Private comment"] })),
});
const qualityRows = [quality("a", 1, 1), quality("b", 1, 3)];
const qualityReport = aggregatePublishedCourses([first, second], qualityRows);
assert.equal(qualityReport.data.kpis.overallSatisfaction, 50, "Combina respuestas, no promedios por curso");
assert.equal(qualityReport.data.kpis.recommendation, 50);
assert.deepEqual(qualityReport.data.series.courseActivitySatisfaction, [{ name: "activity_satisfaction", post: 50 }]);
assert.equal(qualityReport.template.subtitle, "Temporada");
assert.equal(aggregateSeasonQuality(qualityRows)[0]!.distributions[0]!.proposal!.total, 4);
const differentRule = quality("different-rule", 1, 1);
differentRule.distributions.find(row => row.reportUse === "recommendation")!.proposal!.rule = 'Favorables: ["no"]; excluidas: []';
assert.equal(aggregateSeasonQuality([qualityRows[0]!, differentRule])[0]!.distributions.filter(row => row.reportUse === "recommendation").length, 2);
const savedQuality = JSON.stringify(snapshotSeasonQuality(qualityRows));
assert(!savedQuality.includes("Private"), "El resumen no guarda testimonios ni comentarios");
const incompatible = quality("c", 1, 1);
incompatible.distributions[0]!.text = "Different satisfaction question";
assert.equal(aggregatePublishedCourses([first, second], [qualityRows[0]!, incompatible]).data.kpis.overallSatisfaction, "Pendiente", "No mezcla preguntas distintas");
const report = aggregatePublishedCourses([first, second]);
assert.equal(report.data.series.categoryComparison?.[0]?.pre, 25);
assert.equal(report.data.series.categoryComparison?.[0]?.post, 75);
assert.equal(report.data.kpis.overallImprovement, 200);
assert.throws(() => aggregatePublishedCourses([{ ...first, categorySelection: { included: ["C"], excluded: [] } }, second]), /categorías/);
assert.throws(() => aggregatePublishedCourses([{ ...first, primaryDefinitionId: "otro" }, second]), /configuraciones/);
assert.throws(() => aggregatePublishedCourses([{ ...first, questions: first.questions.map(q => ({ ...q, factor: 2 })) }, second]), /configuraciones/);
const historical = course(base(1, 1), base(1, 1));
historical.questions.push({ ...historical.questions[0]!, id: "q2", factor: 3, pre: base(1, 2), post: base(1, 2) });
assert.equal(aggregatePublishedCourses([historical]).data.series.categoryComparison?.[0]?.pre, 62.5, "Los reportes agregados históricos conservan sus factores publicados");
console.log("Agregación de publicaciones verificada");
