import { comparableCourseResults } from "../features/surveys/course-other-questions";
import { CourseCalculationWarnings } from "../features/surveys/CourseCalculationWarnings";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { selectCourseResultCategories, courseComparableImprovement, buildCourseReportPreview, courseResponseCoverage, mostImprovedKnowledge, CourseExpectationUpdateSchema, CourseResultsQuerySchema, scorePrePostAnswer, type CourseResultsDto, type PrePostQuestion } from "@epi/shared";
import { CourseComparison, indexWeightsDiffer, categoryIndexContributions, radarLabelLayout, wrapChartLabel, courseChartRows, subcategoryChartRows, courseIndexDonutCategories, instrumentIndicatorCategory, orderCourseQuestions, rankedCourseQuestions } from "../features/surveys/CourseComparison";
import { CourseResultsPage, CourseResultsView } from "../features/surveys/CourseResultsPage";
import { surveyApi } from "../features/surveys/api";
const base = { valid: 0, blank: 0, nonScorable: 0, invalid: 0, configurationPending: 0, zeroMaximum: 0, points: null, applicableMaximum: null };
const result: CourseResultsDto = { courseId: "course", name: "Curso de prueba", school: "Escuela A", siteId: "site", activity: "Visita", revision: 3, calculatedAt: "2026-11-05T18:00:00Z", methodology: "pending", primaryDefinitionId: "v1", aggregates: [], coverageThreshold: 80, expectedParticipants: null, expectedParticipantsPre: null, expectedParticipantsPost: null, preReceipts: 1, postReceipts: 0, excludedReceipts: 1, contextPendingReceipts: 1, sourcePendingReceipts: 0, complementaryReceipts: 2, unsupportedVersionReceipts: 0, distributions: [{ definitionId: "v1", instrument: "Aprendizaje", version: 1, categoryWeights: [{ category: "Learning", weight: 100 }], subcategoryWeights: [{ category: "Learning", subcategory: "Knowledge", weight: 100 }] }], groups: [{ definitionId: "v1", instrument: "Aprendizaje", version: 1, category: "Learning", subcategory: "Knowledge", pre: { receipts: 1, complete: 0, incomplete: 1, withoutData: 0, validAnswers: 1 }, post: { receipts: 0, complete: 0, incomplete: 0, withoutData: 0, validAnswers: 0 } }], questions: [{ id: "internal-question", definitionId: "v1", instrument: "Aprendizaje", version: 1, text: "Una pregunta larga que debe poder consultarse completa sin deformar la tabla de trazabilidad", category: "Learning", subcategory: "Knowledge", factor: 1, maximum: 1, configurationReady: true, rule: "Respuesta correcta", options: [{ value: "Sí", score: 1 },{ value: "No", score: 0 },{ value: "No sé", score: null }], pre: { ...base, valid: 1, points: 0, applicableMaximum: 1 }, post: { ...base, blank: 2 } }], pending: ["Agregación pendiente", "Base esperada por confirmar"] };
afterEach(() => vi.unstubAllGlobals());
describe("E5 scoring and auditable bases", () => {
 it("identifies an open public course as a course type in the report", () => {
  const report = buildCourseReportPreview({ ...result, isOpenPublic: true, school: "Abierto al público" }, { templateKey: "course-impacts-general", textContent: {} });
  expect(JSON.stringify(report.template)).toContain("Tipo de curso: Abierto al público");
 });

 it("keeps missing coverage unknown and evaluates the exact 80 percent boundary", () => {
  expect(courseResponseCoverage(10, null)).toEqual({ percent: null, meetsThreshold: null });
  expect(courseResponseCoverage(0, 50)).toEqual({ percent: 0, meetsThreshold: false });
  expect(courseResponseCoverage(39, 50).meetsThreshold).toBe(false);
  expect(courseResponseCoverage(40, 50)).toEqual({ percent: 80, meetsThreshold: true });
  expect(courseResponseCoverage(60, 50)).toEqual({ percent: 120, meetsThreshold: true });
  expect(courseResponseCoverage(79999, 100000).meetsThreshold).toBe(false);
  for (const value of [0, -1, 1.5, Infinity, 2147483648]) expect(CourseExpectationUpdateSchema.safeParse({ expectedRevision: 1, expectedParticipantsPre: value, expectedParticipantsPost: 50 }).success).toBe(false);
  expect(CourseExpectationUpdateSchema.safeParse({ expectedRevision: 1, expectedParticipantsPre: null, expectedParticipantsPost: null }).success).toBe(true);
 });
 it("uses independent Pre/Post expected bases, without clipping excess receipts", () => {
  const html = renderToStaticMarkup(<CourseResultsView result={{ ...result, expectedParticipants: 50, expectedParticipantsPre: 50, expectedParticipantsPost: 40, preReceipts: 40, postReceipts: 35 }} />);
  expect(html).toContain("80%"); expect(html).toContain("87.5%"); expect(html).toContain("Alcanza el umbral"); expect(renderToStaticMarkup(<CourseResultsView result={{ ...result, expectedParticipantsPre: 50, expectedParticipantsPost: null, preReceipts: 39, postReceipts: 40 }} />)).toContain("Por debajo del umbral");
  expect(renderToStaticMarkup(<CourseResultsView result={{ ...result, expectedParticipants: 1, expectedParticipantsPre: 1, expectedParticipantsPost: 1, preReceipts: 2 }} />)).toContain("revisa la base y posibles duplicados");
 });
 it("requests only the explicit course with confirmed application date filters", async () => {
  const fetch = vi.fn().mockResolvedValue({ json: () => Promise.resolve({ success: true, data: result }) }); vi.stubGlobal("fetch",fetch);
  expect(await surveyApi.courseResults("course/id","?from=2026-11-01&to=2026-11-05")).toEqual(result);
  expect(fetch.mock.calls[0]![0]).toBe("/api/surveys/courses/course%2Fid/results?from=2026-11-01&to=2026-11-05");
 });
 it("propagates access errors rather than returning zero results", async () => {
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ json: () => Promise.resolve({ success: false, error: { code: "NOT_FOUND", message: "Curso no disponible" } }) }));
  await expect(surveyApi.courseResults("hidden")).rejects.toMatchObject({ code: "NOT_FOUND" });
 });
 it("shows wrong-answer zero separately from no data and states that indices are pending", () => {
  const html = renderToStaticMarkup(<CourseResultsView result={result} details="methodology" onDetailsClose={() => {}} />);
  expect(html).toContain("Puntos sumados: 0"); expect(html).toContain("Máximo respondido: 1"); expect(html).toContain("Puntos sumados: Sin datos"); expect(html).toContain("Cambio relativo Pre/Post: metodología aprobada"); expect(html).toContain("Base esperada por confirmar"); expect(html).not.toContain("internal-question");
 });
 it("renders version provenance, full-question tooltip and non-scorable options", () => {
  const html = renderToStaticMarkup(<CourseResultsView result={result} details="methodology" onDetailsClose={() => {}} />);
  expect(html).toContain(`title="${result.questions[0]!.text}"`); expect(html).toContain("v1"); expect(html).toContain("No puntuable"); expect(html).toContain("Incompletos:"); expect(html).toContain("Puntos por opción"); expect(html).toContain("Learning / Knowledge: 100%");
 });
 it("makes no request or mutation on initial server rendering", () => {
  const fetch = vi.fn(); vi.stubGlobal("fetch",fetch);
  const html = renderToStaticMarkup(<MemoryRouter><CourseResultsPage /></MemoryRouter>);
  expect(html).toContain("Aplicación desde"); expect(html).toContain("Volver al curso"); expect(fetch).not.toHaveBeenCalled();
 });
 it("returns to the selected course rather than losing its review context", () => {
  const html = renderToStaticMarkup(<MemoryRouter initialEntries={["/courses/course-id/results"]}><Routes><Route path="/courses/:id/results" element={<CourseResultsPage />} /></Routes></MemoryRouter>);
  expect(html).toContain('href="/courses?courseId=course-id"'); expect(html).toContain("Volver al curso y sus respuestas");
 });
 it("validates actual calendar dates and does not accept unrelated filters", () => {
  for (const input of [{ from: "2026-11-02", to: "2026-11-01" },{ from: "2026-02-30" },{ page: 2 }]) expect(CourseResultsQuerySchema.safeParse(input).success).toBe(false);
  expect(CourseResultsQuerySchema.safeParse({ from: "2026-11-01", to: "2026-11-01" }).success).toBe(true);
 });
 it("preserves numeric zero while rejecting booleans and compound selections", () => {
  const question: PrePostQuestion = { externalId: "q", text: "Correcta", type: "ONE_ANSWER", role: "SCORED", options: ["0","1"], analysisParticipation: [{ analysisType: "pre_post", enabled: true },{ analysisType: "pre_post_post", enabled: false }], analysisScoring: [{ analysisType: "pre_post", maxScore: 5, correctAnswer: "0", scoringMode: "standard", responsePolicy: { blank: "exclude", invalid: "review" } }] };
  expect(scorePrePostAnswer(question,[0])).toEqual({ reason: "valid", points: 5, maximum: 5 });
  expect(scorePrePostAnswer(question,[false]).points).toBeNull(); expect(scorePrePostAnswer(question,[["0","1"]]).points).toBeNull(); expect(scorePrePostAnswer(question,[null]).maximum).toBeNull();
 });
});


it("ranks positive, zero and negative changes using valid scoring bases, without comparing versions", () => {
 const source = result.questions[0]!;
 const row = (id: string, pre: number, post: number) => ({ ...source, id, text: id, pre: { ...base, valid: 2, points: pre, applicableMaximum: 4 }, post: { ...base, valid: 2, points: post, applicableMaximum: 4 } });
 const comparable = { ...result, postReceipts: 3, questions: [
  row("baja", 4, 2), row("igual", 2, 2), row("sube", 1, 3), row("empate", 2, 4),
  { ...row("otra", 0, 4), definitionId: "v2" }, { ...row("sin-post", 0, 4), post: base },
 ] };
 expect(rankedCourseQuestions(comparable).map(item => [item.id,item.change,item.rank])).toEqual([["sube",200,1],["empate",100,2],["igual",0,3],["baja",-50,4],["sin-post",null,null]]);
 const html = renderToStaticMarkup(<CourseComparison result={comparable} />);
 expect(html).toContain("Información por pregunta");
 expect(html).toContain("Filtrar preguntas por categoría");
 expect(html).toContain("Filtrar categorías");
 expect(html.indexOf("Información por categoría")).toBeLessThan(html.indexOf("Información por pregunta"));
 expect(html.indexOf("Información por pregunta")).toBeLessThan(html.indexOf("Gráficas Pre/Post e índice"));
 expect(html).toContain("Categorías incluidas");
 expect(html).toContain("Mayor mejora");
 const grouped = rankedCourseQuestions(comparable).map(row => ({ ...row, category: ["baja","sube"].includes(row.id) ? "B" : "A", subcategory: "Una" }));
 expect(orderCourseQuestions(grouped, "category-desc").map(row => row.id)).toEqual(["empate","igual","sin-post","sube","baja"]);
 expect(orderCourseQuestions(grouped, "category-asc").map(row => row.id)).toEqual(["igual","empate","sin-post","baja","sube"]);
 expect(orderCourseQuestions(grouped, "global-asc").map(row => row.id)).toEqual(["baja","igual","empate","sube","sin-post"]);
 expect(orderCourseQuestions(grouped, "global-desc").map(row => row.id)).toEqual(["sube","empate","igual","baja","sin-post"]);
 expect(renderToStaticMarkup(<CourseComparison result={result} />)).toContain("Sin datos");
});


it("selects all tied positive knowledge subcategories of the primary version", () => {
 const aggregate = (subcategory: string, change: number, category = "Knowledge", definitionId = "v1") => ({ definitionId, instrument: "Aprendizaje", version: 1, level: "subcategory" as const, category, subcategory, pre: 30, post: 30 + change, change, preEffectiveWeights: [], postEffectiveWeights: [], issue: null });
 expect(mostImprovedKnowledge({ ...result, aggregates: [aggregate("A", 20), aggregate("B", 20), aggregate("C", 0), aggregate("Otra categoría", 40, "Competencies"), aggregate("Otra versión", 45, "Knowledge", "v2")] }).map(row => row.subcategory)).toEqual(["A", "B"]);
});

it("distinguishes excluded blanks from actual question-weight redistribution", () => {
 const question = { ...result.questions[0]!, id: "question-one", category: "Learning", subcategory: "Knowledge", configurationReady: true, factor: 1, maximum: 10, pre: { ...base, valid: 1, blank: 2, points: 10, applicableMaximum: 10 } };
 const second = { ...question, id: "question-two", pre: { ...base, valid: 1, blank: 0, points: 5, applicableMaximum: 10 } };
 const stats = { receipts: 3, complete: 1, incomplete: 2, withoutData: 0, validAnswers: 4 };
 const output: CourseResultsDto = { ...result, questions: [question, second], groups: [{ definitionId: question.definitionId, instrument: question.instrument, version: question.version, category: "Learning", subcategory: "Knowledge", pre: stats, post: stats }], aggregates: [{
  definitionId: question.definitionId, instrument: question.instrument, version: question.version, level: "subcategory", category: "Learning", subcategory: "Knowledge", pre: 75, post: null, change: null, preEffectiveWeights: [{ key: question.id, weight: 50 }, { key: second.id, weight: 50 }], postEffectiveWeights: [], issue: null,
 }] };
 const ordinary = renderToStaticMarkup(<CourseCalculationWarnings result={output} />);
 expect(ordinary).toContain("2 respuestas en blanco");
 expect(ordinary).toContain("grupos con observaciones");
 expect(ordinary).toContain("Todas las preguntas conservan");
 expect(ordinary).not.toContain("se redistribuyó");
 output.questions[1] = { ...second, pre: { ...base, blank: 3 } };
 output.aggregates[0]!.preEffectiveWeights = [{ key: question.id, weight: 100 }];
 expect(renderToStaticMarkup(<CourseCalculationWarnings result={output} />)).toContain("se redistribuyó proporcionalmente");
 output.aggregates[0]!.preEffectiveWeights = [];
 const noData = renderToStaticMarkup(<CourseCalculationWarnings result={output} />);
 expect(noData).toContain("No hay preguntas con datos válidos");
 expect(noData).not.toContain("se redistribuyó");
});

it("shows competency and disposition indicators only for configured instrument categories", () => {
 expect(instrumentIndicatorCategory("Competencies")).toBe("competencies");
 expect(instrumentIndicatorCategory("Competencias")).toBe("competencies");
 expect(instrumentIndicatorCategory("Self-efficacy")).toBe("self-efficacy-dispositions");
 expect(instrumentIndicatorCategory("Environmental Knowledge")).toBe(null);
 const category = (name: string) => ({ definitionId: result.primaryDefinitionId, instrument: "Instrumento", version: 1, level: "category" as const, category: name, subcategory: null, pre: 30, post: 50, change: 20, preEffectiveWeights: [], postEffectiveWeights: [], issue: null });
 const html = renderToStaticMarkup(<CourseComparison result={{ ...result, aggregates: [category("Competencies"), category("Dispositions")] }} />);
 expect(html).toContain("Mayor mejora en competencias");
 expect(html).toContain("Competencies: +20%");
 expect(html).not.toContain("Self Efficacy");
 const absent = renderToStaticMarkup(<CourseComparison result={{ ...result, aggregates: [category("Environmental Knowledge")] }} />);
 expect(absent).not.toContain("Mayor mejora en competencias");
 expect(absent).not.toContain("Criterio pendiente");
});

it("publishes only selected categories and uses proportional weights without altering source results", () => {
 const category = (name: string, pre: number, post: number) => ({ definitionId: result.primaryDefinitionId, instrument: "Instrumento", version: 1, level: "category" as const, category: name, subcategory: null, pre, post, change: post - pre, preEffectiveWeights: [], postEffectiveWeights: [], issue: null });
 const original: CourseResultsDto = { ...result,
  questions: ["A","B","C"].map(category => ({ ...result.questions[0]!, id: category, text: "Pregunta " + category, category })),
  groups: ["A","B","C"].map(category => ({ ...result.groups[0]!, category })),
  aggregates: [category("A",20,40),category("B",80,100),category("C",0,100),{ ...category("IAA",28,88),level:"index",category:null }],
  distributions: [{ ...result.distributions[0]!, categoryWeights: [{category:"A",weight:20},{category:"B",weight:30},{category:"C",weight:50}],subcategoryWeights:[] }],
 };
 const source = JSON.stringify(original);
 const selected = selectCourseResultCategories(original, ["A","B"]);
 expect(selected.categorySelection).toEqual({included:["A","B"],excluded:["C"]});
 expect(selectCourseResultCategories(selected,["A","B"]).categorySelection).toEqual(selected.categorySelection);
 expect(selectCourseResultCategories(selected,["A"]).categorySelection).toEqual({included:["A"],excluded:["B","C"]});
 expect(selected.questions.map(row=>row.category)).toEqual(["A","B"]);
 expect(selected.groups.map(row=>row.category)).toEqual(["A","B"]);
 const index=selected.aggregates.find(row=>row.level==="index")!;
 expect(index.pre).toBe(56);expect(index.post).toBe(76);expect(index.change).toBeCloseTo(35.71428571428572);
 expect(selected.distributions[0]?.categoryWeights).toEqual([{category:"A",weight:40},{category:"B",weight:60}]);
 expect(JSON.stringify(buildCourseReportPreview(selected,{templateKey:"course-impacts-general",textContent:{}},true).data)).not.toContain("Pregunta C");
 const preview = buildCourseReportPreview(original,{templateKey:"course-impacts-general",textContent:{},categories:["A","B"]},true);
 expect(preview.data.tables.categoryBreakdown?.map(row=>row.name)).toEqual(["A","B"]);
 expect(JSON.stringify(original)).toBe(source);
 expect(selectCourseResultCategories(original,["A","B","C"]).aggregates).toBe(original.aggregates);
 for (const selection of [[],["Unknown"],["A","A"]]) expect(()=>selectCourseResultCategories(original,selection)).toThrow();
});

it("connects index donut rings to selected versioned categories and the requested moment", () => {
 const row = (level: "category" | "subcategory" | "index", category: string | null, subcategory: string | null, pre: number | null, post: number | null) => ({ definitionId:result.primaryDefinitionId,instrument:"Instrumento",version:1,level,category,subcategory,pre,post,change:pre===null||post===null?null:post-pre,preEffectiveWeights:[],postEffectiveWeights:[],issue:null });
 const data: CourseResultsDto = { ...result,aggregates:[
  row("index",null,null,40,80),
  row("category","Learning",null,20,70),
  row("subcategory","Learning","Knowledge",null,65),
  row("subcategory","Learning","Attitudes",40,75),
  row("category","Dispositions",null,60,90),
  row("subcategory","Dispositions","Habits",60,90),
 ],distributions:[{...result.distributions[0]!,categoryWeights:[{category:"Learning",weight:60},{category:"Dispositions",weight:40}],subcategoryWeights:[{category:"Learning",subcategory:"Knowledge",weight:30},{category:"Learning",subcategory:"Attitudes",weight:70},{category:"Dispositions",subcategory:"Habits",weight:100}]}] };
 const post=courseIndexDonutCategories(data,"post",()=>"#123456")!;
 expect(post.map(category=>[category.label,category.weight,category.value])).toEqual([["Learning",60,70],["Dispositions",40,90]]);
 expect(post[0]?.children.map(child=>[child.label,child.weight,child.value])).toEqual([["Knowledge",30,65],["Attitudes",70,75]]);
 expect(courseIndexDonutCategories(data,"pre",()=>"#123456")?.[0]?.children[0]?.value).toBeNull();
 expect(courseIndexDonutCategories({...data,distributions:[]},"post",()=>"#123456")).toBeNull();
 const html=renderToStaticMarkup(<CourseComparison result={data}/>);
 expect(html).toContain("Índice de alfabetización ambiental");
 expect(html).toContain('viewBox="0 0 800 ' );
 expect(html).not.toContain("foreignObject");
});

it("charts category and subcategory levels without merging repeated names", () => {
 const row = (level: "category" | "subcategory", category: string, subcategory: string | null) => ({ definitionId: "v1", instrument: "Learning", version: 1, level, category, subcategory, pre: 40, post: 60, change: 20, preEffectiveWeights: [], postEffectiveWeights: [], issue: null });
 const rows = [row("category", "A", null), row("subcategory", "A", "General"), row("subcategory", "B", "General")];
 expect(courseChartRows(rows, "category").map(item => item.name)).toEqual(["A"]);
 expect(courseChartRows(rows, "subcategory").map(item => item.name)).toEqual(["General", "General"]);
 expect(courseChartRows(rows, "subcategory")[0]).toMatchObject({ pre: 40, post: 60 });
 expect(subcategoryChartRows(rows, "")).toHaveLength(2);
 expect(subcategoryChartRows(rows, "A").map(item => item.category)).toEqual(["A"]);
 expect(subcategoryChartRows(rows, "B").map(item => item.category)).toEqual(["B"]);
});


it("keeps all subcategories in the chart data", () => {
 const rows = Array.from({ length: 23 }, (_, i) => ({ definitionId: "v1", instrument: "Learning", version: 1, level: "subcategory" as const, category: "A", subcategory: `Subcategoría ${i}`, pre: 40, post: 60, change: 20, preEffectiveWeights: [], postEffectiveWeights: [], issue: null }));
 expect(courseChartRows(rows, "subcategory")).toHaveLength(23);
 expect(courseChartRows(rows, "subcategory")[22]?.name).toBe("Subcategoría 22");
});

it("wraps complete chart labels, including very long words", () => {
 expect(wrapChartLabel("Consumer and Economic Action", 15)).toEqual(["Consumer and", "Economic Action"]);
 expect(wrapChartLabel("Extraordinary", 5)).toEqual(["Extra", "ordin", "ary"]);
});


it("places every radar label in separated rows within the chart", () => {
 const names = Array.from({ length: 23 }, (_, index) => `Subcategoría con nombre largo ${index}`);
 for (const width of [360, 900, 1500]) {
  const layout = radarLabelLayout(names, width);
  expect(layout.positions).toHaveLength(23);
  for (const side of [true, false]) {
   const y = layout.positions.filter(p => p.right === side).map(p => p.y).sort((a, b) => a - b);
   const height = Math.max(...layout.lines.map(lines => lines.length)) * 14;
   expect(y.every((value, index) => index === 0 || value - y[index - 1]! >= height)).toBe(true);
   expect(y[0]).toBeGreaterThan(0);
   expect(y[y.length - 1]).toBeLessThan(layout.height);
  }
 }
});


it("recognizes scientific skills and uses effective weights for category contributions", () => {
 expect(instrumentIndicatorCategory("Scientific Skills")).toBe("competencies");
 const category = (name: string, pre: number | null, post: number | null) => ({ definitionId: "v1", instrument: "Learning", version: 1, level: "category" as const, category: name, subcategory: null, pre, post, change: null, preEffectiveWeights: [], postEffectiveWeights: [], issue: null });
 const rows = [category("A", 50, 80), category("B", 100, null)];
 const index = { ...category("index", 75, 80), level: "index" as const, category: null, preEffectiveWeights: [{ key: "A", weight: 50 }, { key: "B", weight: 50 }], postEffectiveWeights: [{ key: "A", weight: 100 }] };
 expect(categoryIndexContributions(rows, index)).toEqual([{ moment: "Pre", category0: 25, category1: 50 }, { moment: "Post", category0: 80, category1: null }]);
 expect(categoryIndexContributions(rows, undefined)[0]).toMatchObject({ category0: null });
});


it("warns when effective category weights change between moments", () => {
 const index = { definitionId: "v1", instrument: "Learning", version: 1, level: "index" as const, category: null, subcategory: null, pre: 50, post: 60, change: 20, issue: null, preEffectiveWeights: [{key:"A",weight:40},{key:"B",weight:60}], postEffectiveWeights: [{key:"B",weight:60},{key:"A",weight:40}] };
 expect(indexWeightsDiffer(index)).toBe(false);
 expect(indexWeightsDiffer({...index, postEffectiveWeights:[{key:"A",weight:100}]})).toBe(true);
 expect(indexWeightsDiffer({...index, post:null})).toBe(false);
});

it("recalculates the visible index when a category has only one moment", () => {
 const row = (level: "category" | "index", category: string | null, pre: number | null, post: number | null) => ({ definitionId: "v1", instrument: "Aprendizaje", version: 1, level, category, subcategory: null, pre, post, change: null, preEffectiveWeights: [], postEffectiveWeights: [], issue: null });
 const source: CourseResultsDto = { ...result, aggregates: [row("category", "Learning", 40, 60), row("category", "Other", 50, null), row("index", null, 45, 60)], distributions: [{...result.distributions[0]!, categoryWeights: [{category:"Learning",weight:50},{category:"Other",weight:50}]}] };
 const visible = comparableCourseResults(source, new Set(["Other"]));
 expect(visible?.aggregates.find(item => item.level === "index")).toMatchObject({pre:40,post:60,change:50});
 expect(visible?.aggregates.some(item => item.category === "Other")).toBe(false);
 expect(comparableCourseResults(source, new Set(["Learning", "Other"]))).toBeNull();
});

it("calculates overall improvement from the same categories in both moments", () => {
 const row = (category: string, pre: number | null, post: number | null) => ({ definitionId: "v1", instrument: "Aprendizaje", version: 1, level: "category" as const, category, subcategory: null, pre, post, change: null, preEffectiveWeights: [], postEffectiveWeights: [], issue: null });
 const source: CourseResultsDto = { ...result, aggregates: [row("Learning", 40, 60), row("Other", 80, null)], distributions: [{...result.distributions[0]!, categoryWeights: [{category:"Learning",weight:50},{category:"Other",weight:50}]}] };
 expect(courseComparableImprovement(source)).toMatchObject({ pre: 40, post: 60, change: 50, included: ["Learning"], excluded: ["Other"] });
 expect(buildCourseReportPreview(source, {templateKey:"course-impacts-general",textContent:{}}).data.kpis.overallImprovement).toBe(50);
 const both = { ...source, aggregates: [row("Learning",40,60),row("Other",80,100)] };
 expect(courseComparableImprovement(both).pre).toBe(60);
 expect(courseComparableImprovement(both).post).toBe(80);
 expect(courseComparableImprovement(both).change).toBeCloseTo(33.333333, 5);
 const selected = selectCourseResultCategories(both, ["Learning"]);
 expect(courseComparableImprovement(selected)).toMatchObject({ pre: 40, post: 60, change: 50, included: ["Learning"] });
 expect(buildCourseReportPreview(both, {templateKey:"course-impacts-general",textContent:{},categories:["Learning"]}).data.kpis.overallImprovement).toBe(50);
 expect(courseComparableImprovement(selectCourseResultCategories(both, ["Other"])).change).toBeCloseTo(25);
 const decline = { ...source, aggregates: [row("Learning", 60, 30)] };
 expect(courseComparableImprovement(decline).change).toBe(-50);
 expect(buildCourseReportPreview(decline, {templateKey:"course-impacts-general",textContent:{}}).data.kpis.overallImprovement).toBe(0);
 const noComparable = { ...source, aggregates: [row("Learning",40,null), row("Other",null,70)] };
 expect(courseComparableImprovement(noComparable).change).toBeNull();
 const zero = { ...source, aggregates: [row("Learning",0,60)] };
 expect(courseComparableImprovement(zero).change).toBeNull();
 const missingWeight = { ...source, distributions: [{...source.distributions[0]!, categoryWeights: [{category:"Learning",weight:null}]}] };
 expect(courseComparableImprovement(missingWeight).change).toBeNull();
});


it("shows the larger pre/post count separately for men and women", () => {
 const data = { ...result, demographics: { pre: { men: 6, women: 3, other: 0, unknown: 0 }, post: { men: 7, women: 3, other: 0, unknown: 0 } } };
 const html = renderToStaticMarkup(<CourseComparison result={data} />);
 expect(html).toContain("7 hombres</h2><p>Pre: 6 · Post: 7</p>");
 expect(html).toContain("3 mujeres</h2><p>Pre: 3 · Post: 3</p>");
 const reverse = { ...data, demographics: { pre: { men: 8, women: 5, other: 0, unknown: 0 }, post: { men: 7, women: 3, other: 0, unknown: 0 } } };
 const reversed = renderToStaticMarkup(<CourseComparison result={reverse} />);
 expect(reversed).toContain("8 hombres</h2><p>Pre: 8 · Post: 7</p>");
 expect(reversed).toContain("5 mujeres</h2><p>Pre: 5 · Post: 3</p>");
});
