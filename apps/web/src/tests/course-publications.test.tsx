import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { PublishCourseEditionSchema, buildCourseReportPreview, type CourseResultsDto, type CourseComplementResultsDto } from "@epi/shared";
import { surveyApi } from "../features/surveys/api";
import { PublishedCourseReportsPage } from "../features/reports/PublishedCourseReportsPage";
afterEach(() => vi.unstubAllGlobals());
describe("published course reports", () => {
 it("requests saved publications without recomputing current results", async () => {
  const fetch = vi.fn().mockResolvedValue({ json: () => Promise.resolve({ success: true, data: {} }) }); vi.stubGlobal("fetch",fetch);
  await surveyApi.publishedCourseReports(2, "Escuela & costa"); await surveyApi.publishedCourseReport("publication/id"); await surveyApi.courseReportHistory("course/id",3);
  expect(fetch.mock.calls.map(call => call[0])).toEqual(["/api/surveys/published-courses?page=2&school=Escuela+%26+costa","/api/surveys/published-courses/publication%2Fid","/api/surveys/courses/course%2Fid/publications?page=3"]);
 });
 it("publishes only the saved revision and expected history version, never client indicators", async () => {
  const fetch = vi.fn().mockResolvedValue({ json: () => Promise.resolve({ success: true, data: {} }) }); vi.stubGlobal("fetch",fetch);
  await surveyApi.publishCourseEdition("course/id",8,2);
  expect(fetch.mock.calls[0]![0]).toBe("/api/surveys/courses/course%2Fid/publications");
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ expectedRevision: 8, expectedVersion: 2 });
  expect(PublishCourseEditionSchema.safeParse({ expectedRevision: 8, expectedVersion: 2, overallImprovement: 100 }).success).toBe(false);
  expect(PublishCourseEditionSchema.safeParse({ expectedRevision: -1, expectedVersion: 0 }).success).toBe(false);
 });
 it("renders a reader entry without draft controls, mutation or a live data request", () => {
  const fetch = vi.fn(); vi.stubGlobal("fetch",fetch);
  const html = renderToStaticMarkup(<MemoryRouter><PublishedCourseReportsPage /></MemoryRouter>);
  expect(html).not.toContain(">Recargar</button>");
  expect(html).toContain("Reportes"); expect(html).not.toContain("Guardar borrador"); expect(fetch).not.toHaveBeenCalled();
 });
 it("maps approved learning aggregates into existing templates and never fabricates CQS or rankings", () => {
  const result = { name: "Curso", primaryDefinitionId: "v1", expectedParticipants: 50, expectedParticipantsPre: 50, expectedParticipantsPost: 50, preReceipts: 40, postReceipts: 40, excludedReceipts: 0, contextPendingReceipts: 0, sourcePendingReceipts: 0, revision: 2, calculatedAt: "2026-11-06T00:00:00Z", groups: [], questions: [], distributions: [{ definitionId: "v1", categoryWeights: [{ category: "Knowledge", weight: 100 }] }], pending: ["CQS pendiente"], aggregates: [
    { definitionId: "v1", level: "category", category: "Knowledge", pre: 25, post: 75, change: 50, instrument: "Aprendizaje", version: 1 },
    { definitionId: "v1", level: "index", category: null, pre: 25, post: 75, change: 50, instrument: "Aprendizaje", version: 1 },
  ] } as unknown as CourseResultsDto;
  const document = buildCourseReportPreview(result,{ templateKey: "course-impacts-general", textContent: {} },true);
  expect(document.data.kpis.overallImprovement).toBe(200); expect(document.data.kpis.overallSatisfaction).toBe("Pendiente");
  expect(document.data.series.categoryComparison).toEqual([{ name: "Knowledge", pre: 25, post: 75 }]); expect(document.data.tables.mostImproved).toEqual([]);
  expect(document.template.title).not.toContain("Borrador");
  expect(JSON.stringify(document.template.blocks)).toContain("PUBLICADO");
 });
 it("uses separate quality roles and the two largest scientific improvements", () => {
  const result = { name: "Course", activity: "Island Ecology", school: "Group A", primaryDefinitionId: "v1", distributions: [{ definitionId: "v1", categoryWeights: [{ category: "Scientific Skills", weight: 100 }] }], aggregates: [
   { definitionId: "v1", level: "category", category: "Scientific Skills", pre: 50, post: 75 },
   ...[{ subcategory: "First", change: 20 }, { subcategory: "Second", change: 40 }, { subcategory: "Third", change: 30 }].map(item => ({ ...item, definitionId: "v1", level: "subcategory", category: "Scientific Skills", pre: 50, post: 75 }))
  ], groups: [], pending: [], questions: [] } as unknown as CourseResultsDto;
  const proposal = (percentage: number) => ({ percentage, favorable: percentage, total: 100, rule: "provisional", provisional: true as const });
  const quality = [{ distributions: [{ id: "s", reportUse: "overall_satisfaction", proposal: proposal(90) }, { id: "r", reportUse: "recommendation", proposal: proposal(80) }, { id: "a", text: "Outdoor activities", reportUse: "activity_satisfaction", proposal: proposal(70) }, ...[40, 60, 80, 90, 100].map((score, i) => ({ id: `extra${i}`, text: `Activity ${i}`, reportUse: "activity_satisfaction", proposal: proposal(score) }))] }] as unknown as CourseComplementResultsDto[];
  const document = buildCourseReportPreview(result, { templateKey: "course-impacts-general", textContent: {} }, false, quality);
  expect(document.template.title).toContain("Island Ecology"); expect(document.template.subtitle).toBe("Group A");
  expect(document.data.kpis.overallSatisfaction).toBe(90); expect(document.data.kpis.recommendation).toBe(80);
  expect(document.data.series.courseActivitySatisfaction).toEqual([{ name: "Activity 4", post: 100 }, { name: "Activity 3", post: 90 }, { name: "Activity 2", post: 80 }, { name: "Outdoor activities", post: 70 }, { name: "Activity 1", post: 60 }]);
  expect([document.data.texts.scientificTopOne, document.data.texts.scientificTopTwo]).toEqual(["Second", "Third"]);
  expect(document.data.texts.qualityNotice).toBeUndefined();
 });

});
