import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { CourseReportDraftSchema, SaveCourseReportDraftSchema, type CourseResultsDto, type CourseComplementResultsDto } from "@epi/shared";
import { buildCourseReportPreview } from "../features/reports/course-report-preview";
import { courseImpactsGeneralTemplate } from "../features/reports/templates/course-impacts.template";
import { ReportRenderer, orderedImpactCategories, impactCategoryColor } from "../features/reports/components/ReportRenderer";
import { brandColors } from "../config/theme";
import { I18nProvider } from "../lib/i18n";
import { CourseReportPage } from "../features/reports/CourseReportPage";
import { surveyApi } from "../features/surveys/api";
const result: CourseResultsDto = { courseId: "course", name: "Curso", school: "Escuela", siteId: "site", activity: "Visita", revision: 3, calculatedAt: "2026-11-05T18:00:00Z", methodology: "pending", primaryDefinitionId: "v1", aggregates: [], coverageThreshold: 80, expectedParticipants: null, expectedParticipantsPre: null, expectedParticipantsPost: null, preReceipts: 2, postReceipts: 1, excludedReceipts: 1, contextPendingReceipts: 0, sourcePendingReceipts: 0, complementaryReceipts: 1, unsupportedVersionReceipts: 0, distributions: [], questions: [], groups: [{ definitionId: "v1", instrument: "Aprendizaje", version: 1, category: "Learning", subcategory: "Knowledge", pre: { receipts: 2, complete: 1, incomplete: 1, withoutData: 0, validAnswers: 3 }, post: { receipts: 1, complete: 1, incomplete: 0, withoutData: 0, validAnswers: 2 } }], pending: ["Agregación por confirmar"] };
const draft = { templateKey: "course-impacts-general" as const, textContent: { studentQuote: "Aprendí sobre conservación", spotlightText: "Observaciones\nTexto manual" } };
afterEach(() => vi.unstubAllGlobals());
describe("E6 course draft and existing templates", () => {
 it("reuses the template without changing it or inventing indicators", () => {
  const before = JSON.stringify(courseImpactsGeneralTemplate); const output = buildCourseReportPreview(result,draft);
  expect(JSON.stringify(courseImpactsGeneralTemplate)).toBe(before); expect(output.data.kpis.overallImprovement).toBe("No disponible (Pre es cero o faltan datos)"); expect(output.data.series.categoryComparison).toEqual([]); expect(output.data.tables.mostImproved).toEqual([]); expect(output.data.tables.courseBases![0]!.pre).toBe(2); expect(output.data.texts.studentQuote).toBe(draft.textContent.studentQuote);
  expect(output.template.blocks.some(block => block.type === "text" && block.content?.includes("NO PUBLICADO"))).toBe(true);
 });
 it("includes approved CQS results in published report data", () => {
  const quality: CourseComplementResultsDto = { courseId: "course", courseName: "Curso", definitionId: "quality", instrument: "CQS", version: 1, kind: "CQS", receipts: 10, excluded: 0, contextPending: 0, sourcePending: 0, questions: [], comparison: [], pending: [], distributions: [
   { id: "sat", text: "Satisfaction", category: null, subcategory: null, answered: 10, blank: 0, invalid: 0, options: [], reportUse: "overall_satisfaction", proposal: { favorable: 8, total: 10, percentage: 80, rule: "favorable / total", provisional: true } },
   { id: "rec", text: "Recommend", category: null, subcategory: null, answered: 10, blank: 0, invalid: 0, options: [], reportUse: "recommendation", proposal: { favorable: 9, total: 10, percentage: 90, rule: "yes / total", provisional: true } },
   { id: "activity", text: "Outdoor", category: null, subcategory: null, answered: 10, blank: 0, invalid: 0, options: [], reportUse: "activity_satisfaction", proposal: { favorable: 7, total: 10, percentage: 70, rule: "favorable / total", provisional: true } },
  ] };
  const output = buildCourseReportPreview(result, draft, true, [quality]);
  expect(output.data.kpis.overallSatisfaction).toBe(80); expect(output.data.kpis.recommendation).toBe(90);
  expect(output.data.series.courseActivitySatisfaction).toEqual([{ name: "Outdoor", post: 70 }]);
  quality.distributions[0]!.proposal!.percentage = 10;
  expect(output.data.kpis.overallSatisfaction).toBe(80);
 });
 it("shows pending markers and provenance without zero or NaN percentages", () => {
  const output = buildCourseReportPreview(result,draft); const html = renderToStaticMarkup(<ReportRenderer {...output} mode="document" />);
  expect(html).toContain('data-report-page="1"'); expect(html).toContain('data-report-page="2"'); expect(html).not.toContain("Componentes pendientes"); expect(html).not.toContain("Agregación por confirmar");
  expect(html).not.toContain("Confirmar Testimonio"); expect(html).not.toContain("Editar Testimonio"); expect(html).toContain("Mejora general"); expect(html).toContain("Pendiente"); expect(html).not.toContain("Bases disponibles por subcategoría y versión"); expect(html).not.toContain("Curso y procedencia"); expect(html).not.toContain("Resultados de aprendizaje —"); expect(html).toContain("Aprendí sobre conservación"); expect(html).not.toContain("NaN"); expect(html).not.toMatch(/>0%</g); expect(html).not.toContain("+—%");
 });
 it("matches category chart order and colors to the descriptions without changing data indexes", () => {
  const rows = ["Dispositions", "Knowledge", "Socioemotional Skills", "Scientific Skills"].map(name => ({ name }));
  const ordered = orderedImpactCategories(rows);
  expect(ordered.map(({ row }) => row.name)).toEqual(["Knowledge", "Dispositions", "Scientific Skills", "Socioemotional Skills"]);
  expect(ordered.map(({ index }) => index)).toEqual([1, 0, 3, 2]);
  expect(ordered.map(({ row, index }) => impactCategoryColor(String(row.name), index))).toEqual([brandColors.orange, brandColors.blue, brandColors.lightGreen, brandColors.purple]);
 });
 it("localizes fixed text and selects Mexico artwork by site", () => {
  const output = buildCourseReportPreview({ ...result, siteName: "México" }, draft);
  vi.stubGlobal("localStorage", { getItem: () => "en", setItem: () => {} });
  const html = renderToStaticMarkup(<I18nProvider><ReportRenderer {...output} /></I18nProvider>);
  expect(html).toContain("The above graph depicts the percentage");
  expect(html).toContain("would recommend this course to other students");
  expect(html).toContain("header-icon-mexico.svg"); expect(html).toContain("satisfactory-icon-mexico.svg");
  expect(html).not.toContain('aria-label="Confirm Recomendación"');
  const other = buildCourseReportPreview({ ...result, siteName: "Otro sitio" }, draft);
  const otherHtml = renderToStaticMarkup(<I18nProvider><ReportRenderer {...other} /></I18nProvider>);
  expect(otherHtml).not.toContain("header-icon-mexico.svg"); expect(otherHtml).not.toContain("satisfactory-icon-mexico.svg");
 });
 it.each([
  ["Belice", "belice"], ["Belize", "belice"], ["Costa Rica", "cr"],
  ["Galápagos", "galapagos"], ["Yellowstone", "yell"],
 ])("uses the supplied report artwork for %s", (siteName, asset) => {
  const output = buildCourseReportPreview({ ...result, siteName }, draft);
  const html = renderToStaticMarkup(<ReportRenderer {...output} mode="document" />);
  expect(html).toContain(`header-icon-${asset}.svg`);
  expect(html).toContain(`satisfactory-icon-${asset}.svg`);
 });
 it("includes the saved expected base and each moment coverage in the exported report content", () => {
  const output = buildCourseReportPreview({ ...result, expectedParticipants: 50, expectedParticipantsPre: 50, expectedParticipantsPost: 50, preReceipts: 40, postReceipts: 35 },draft);
  const context = output.template.blocks.find(block => block.id === "course-review-context");
  if (!context || context.type !== "text") throw new Error("Falta el contexto del reporte");
  expect(context.content).toContain("Participantes esperados Pre: 50");
  expect(context.content).toContain("Pre: 80% (alcanza 80%)");
  expect(context.content).toContain("Post: 70% (no alcanza 80%)");
 });
 it("renders valid zero and positive indicators immediately in document mode", () => {
  const output = buildCourseReportPreview(result,draft); output.data.kpis = { overallSatisfaction: 0, overallImprovement: 25 };
  const html = renderToStaticMarkup(<ReportRenderer {...output} mode="document" />); expect(html).toContain("0%"); expect(html).toContain("25%");
 });
 it("clamps historical negative improvement and hides negative or missing knowledge improvements", () => {
  const output = buildCourseReportPreview(result, draft); output.data.kpis.overallImprovement = -20; output.data.tables.mostImproved = [{ name: "Negative knowledge", change: -5 }];
  const html = renderToStaticMarkup(<ReportRenderer {...output} mode="document" />);
  expect(html).toContain("0%"); expect(html).not.toContain("-20%"); expect(html).not.toContain("Negative knowledge");
  output.data.tables.mostImproved = [{ name: "Positive knowledge", change: 10 }];
  expect(renderToStaticMarkup(<ReportRenderer {...output} mode="document" />)).toContain("Positive knowledge");
 });
 it("does not turn an empty historical template into zero satisfaction", () => {
  const html = renderToStaticMarkup(<ReportRenderer template={courseImpactsGeneralTemplate} data={{ kpis: {}, series: {}, tables: {}, texts: {} }} mode="document" />);
  expect(html).toContain("Mejora general"); expect(html).not.toMatch(/>0%</g); expect(html).not.toContain("NaN");
 });
 it("rejects unknown templates, calculated/manual injection, excessive text and invalid dates", () => {
  for (const value of [{ ...draft, templateKey: "unknown" },{ ...draft, textContent: { overallImprovement: "100" } },{ ...draft, textContent: { studentQuote: "x".repeat(5001) } },{ ...draft, from: "2026-11-05", to: "2026-11-01" }]) expect(CourseReportDraftSchema.safeParse(value).success).toBe(false);
  expect(SaveCourseReportDraftSchema.safeParse({ expectedRevision: -1, draft }).success).toBe(false);
 });
 it("preserves manual image URLs in the preview and rejects unsafe addresses", () => {
  const withImages = { ...draft, textContent: { ...draft.textContent, heroPhotoUrl: "https://example.test/foto.jpg", coursePhotoUrl: "https://example.test/curso.jpg", coursePhotoCaption: "Actividad" } };
  expect(CourseReportDraftSchema.safeParse(withImages).success).toBe(true);
  expect(buildCourseReportPreview(result, withImages).data.texts.coursePhotoCaption).toBe("Actividad");
  expect(CourseReportDraftSchema.safeParse({ ...draft, textContent: { heroPhotoUrl: "javascript:alert(1)" } }).success).toBe(false);
 });
 it("lets a report editor select images and edit manual fields in place", () => {
  const output = buildCourseReportPreview(result,draft);
  const html = renderToStaticMarkup(<ReportRenderer {...output} editContent={() => {}} editImage={() => {}} />);
  expect(html).toContain('type="file"'); expect(html).toContain('aria-label="Fotografía de portada"');
  expect(html).toContain("máximo 5 MB"); expect(html).toContain("14:5"); expect(html).toContain("4:3"); expect(html).toContain('alt="Ecology Project International"');
  expect(html).toContain('aria-label="Testimonio"'); expect(html).toContain('aria-label="Pie de foto"');
  for (const field of ["Testimonio", "Impactos de conservación", "Pie de foto"]) expect(html).toContain(`aria-label="Confirmar ${field}"`);
  expect(html).toContain("Impacto destacado: método científico"); expect(html).not.toContain('aria-label="Confirmar Impact Spotlight"');
  const image = "data:image/png;base64,iVBORw0KGgoAAA==";
  expect(CourseReportDraftSchema.safeParse({ ...draft, textContent: { heroPhotoUrl: image } }).success).toBe(true);
  expect(buildCourseReportPreview(result, { ...draft, textContent: { heroPhotoUrl: image } }).data.texts.heroPhotoUrl).toBe(image);
  expect(CourseReportDraftSchema.safeParse({ ...draft, textContent: { heroPhotoUrl: "data:image/svg+xml;base64,AAAA" } }).success).toBe(false);
 });
 it("sends draft revision and explicit content to the scoped endpoint", async () => {
  const fetch = vi.fn().mockResolvedValue({ json: () => Promise.resolve({ success: true, data: {} }) }); vi.stubGlobal("fetch",fetch);
  await surveyApi.saveCourseReportDraft("course/id",3,draft);
  expect(fetch.mock.calls[0]![0]).toBe("/api/surveys/courses/course%2Fid/report-draft"); expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ expectedRevision: 3, draft });
 });
 it("does not write or publish on initial rendering", () => {
  const fetch = vi.fn(); vi.stubGlobal("fetch",fetch); const html = renderToStaticMarkup(<MemoryRouter><CourseReportPage /></MemoryRouter>);
  expect(html).toContain("NO PUBLICADO"); expect(fetch).not.toHaveBeenCalled();
 });
});


it("populates the radar and spotlight from the selected instrument and categories", () => {
 const aggregate = (category: string, subcategory: string, pre: number | null, post: number | null, definitionId = "v1") => ({ definitionId, instrument: "Aprendizaje", version: 1, level: "subcategory" as const, category, subcategory, pre, post, change: null, issue: null, preEffectiveWeights: [], postEffectiveWeights: [] });
 const data = buildCourseReportPreview({ ...result, aggregates: [aggregate("Knowledge", "Ecology", 40, 60), aggregate("Scientific Skills", "Ask questions", 70, 80), aggregate("Competencies", "Analyze", null, 75), aggregate("Knowledge", "Other version", 20, 30, "v2"), aggregate("Scientific Skills", "No data", null, null)] }, draft).data;
 expect(data.series.courseImpactRows).toEqual([{name:"Ecology",category:"Knowledge",pre:40,post:60},{name:"Ask questions",category:"Scientific Skills",pre:70,post:80},{name:"Analyze",category:"Competencies",pre:null,post:75}]);
 expect(data.series.spotlightRows).toEqual([{name:"Ask questions",category:"Scientific Skills",pre:70,post:80},{name:"Analyze",category:"Competencies",pre:null,post:75}]);
});

it("omits categories without both moments from the course report even if the draft includes them", () => {
 const output = buildCourseReportPreview({ ...result, questionObservations: [
  { id: "a", definitionId: "v1", text: "A", type: "LIKERT", role: "SCORED", category: "Knowledge", pre: 3, post: 3 },
  { id: "b", definitionId: "v1", text: "B", type: "LIKERT", role: "SCORED", category: "Behaviors", pre: 3, post: 0 },
 ], questions: ["Knowledge", "Behaviors"].map(category => ({ definitionId: "v1", category } as any)) }, { ...draft, categories: ["Knowledge", "Behaviors"] });
 expect(output.data.texts.overallChangeLabel).toBeDefined();
 const context = output.template.blocks.find(block => block.id === "course-review-context");
 if (!context || context.type !== "text") throw new Error("Missing context");
 expect(context.content).toContain("Categorías incluidas: Knowledge");
 expect(context.content).toContain("Categorías excluidas: Behaviors");
});
