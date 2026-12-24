import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../lib/i18n";
import { renderToStaticMarkup } from "react-dom/server";
import { cqsMappingIssues, cqsReportRuleIssues, CqsMappingSchema } from "@epi/shared";
import { CqsMappingEditor, emptyCqsMapping, detectCqsInstructors } from "../features/surveys/CqsMappingEditor";
import { editableDraft } from "../features/surveys/JotformFormsCatalog";

const questions = ["group", "role", "one", "two", "q1", "q2", "general"].map(externalId => ({ externalId, text: externalId }));
const mapping = { groupQuestion: "group", participantTypeQuestion: "role", instructors: [{ nameQuestion: "one", questionIds: ["q1"] }, { nameQuestion: "two", questionIds: ["q2"] }], courseQuestions: ["general"] };
describe("CQS mapping", () => {
  it("allows drafts and validates identity, duplicate roles and missing questions on activation", () => {
    expect(CqsMappingSchema.safeParse(emptyCqsMapping()).success).toBe(true);
    expect(cqsMappingIssues(mapping, questions.map(q => q.externalId))).toEqual([]);
    expect(cqsMappingIssues({ ...mapping, activityQuestion: "activity" }, [...questions.map(q => q.externalId), "activity"])).toEqual([]);
    expect(cqsMappingIssues({ ...mapping, activityQuestion: "group" }, questions.map(q => q.externalId))).not.toEqual([]);
    expect(cqsMappingIssues({ ...mapping, activityQuestion: "missing" }, questions.map(q => q.externalId))).not.toEqual([]);
    expect(cqsMappingIssues(emptyCqsMapping(), questions.map(q => q.externalId))).not.toEqual([]);
    expect(cqsMappingIssues({ ...mapping, courseQuestions: ["q1"] }, questions.map(q => q.externalId))).not.toEqual([]);
    expect(cqsMappingIssues(mapping, ["group"])).not.toEqual([]);
    expect(cqsMappingIssues({ ...mapping, reportUses: [{ questionId: "general", use: "overall_satisfaction" }] }, questions.map(q => q.externalId))).toEqual([]);
    expect(cqsMappingIssues({ ...mapping, reportUses: [{ questionId: "q1", use: "overall_satisfaction" }] }, questions.map(q => q.externalId))).not.toEqual([]);
    expect(cqsMappingIssues({ ...mapping, reportUses: [{ questionId: "general", use: "testimonial" }, { questionId: "general", use: "recommendation" }] }, questions.map(q => q.externalId))).not.toEqual([]);
    expect(cqsMappingIssues({ ...mapping, participantTypeQuestion: "", professionalDevelopmentQuestions: ["general"] }, questions.map(q => q.externalId))).not.toEqual([]);
    expect(cqsMappingIssues({ ...mapping, participantTypeQuestion: "", courseQuestions: [], professionalDevelopmentQuestions: ["general"] }, questions.map(q => q.externalId))).toEqual([]);
    expect(cqsMappingIssues({ ...mapping, instructors: [mapping.instructors[0]!, { nameQuestion: "", questionIds: ["q2"] }] }, questions.map(q => q.externalId))).not.toEqual([]);
  });
  it("requires explicit favorable answers and validates excluded options", () => {
    const question = [{ externalId: "general", text: "Recomendación", options: ["Sí", "No", "Tal vez"] }];
    const item = { questionId: "general", use: "recommendation" as const };
    expect(cqsReportRuleIssues({ ...mapping, reportUses: [{ questionId: "general", use: "overall_satisfaction" }] }, question)).not.toEqual([]);
    expect(cqsReportRuleIssues({ ...mapping, reportUses: [{ questionId: "general", use: "overall_satisfaction", favorableOptions: ["Sí"] }] }, question)).toEqual([]);
    expect(cqsReportRuleIssues({ ...mapping, reportUses: [item] }, question)).not.toEqual([]);
    expect(cqsReportRuleIssues({ ...mapping, reportUses: [{ ...item, favorableOptions: ["Sí"], excludedOptions: ["Tal vez"] }] }, question)).toEqual([]);
    expect(cqsReportRuleIssues({ ...mapping, reportUses: [{ ...item, favorableOptions: ["Sí"], excludedOptions: ["Sí"] }] }, question)).not.toEqual([]);
    expect(cqsReportRuleIssues({ ...mapping, reportUses: [{ ...item, favorableOptions: ["Otra"] }] }, question)).not.toEqual([]);
  });
  it("renders the identification fields and detects unsaved mapping edits", () => {
    const html = renderToStaticMarkup(<CqsMappingEditor value={mapping} questions={questions} onChange={() => {}} />);
    expect(html).toContain("Grupo o curso"); expect(html).toContain("Tipo de participante"); expect(html).toContain("Nombre del participante"); expect(html).toContain("Identificación del instructor 2"); expect(html).toContain("Identificación del instructor 3"); expect(html).toContain("Pregunta que identifica la actividad"); expect(html).toContain("Evaluación del curso"); expect(html).toContain("Professional Development"); expect(html).toContain("Usar en el reporte como"); expect(html).toContain("Satisfacción general");
    const draft = { siteId: null, type: "LOCAL" as const, instrumentName: "CQS", activityName: "Curso", instrumentKind: "CQS" as const };
    expect(editableDraft({ ...draft, cqsMapping: mapping })).not.toEqual(editableDraft({ ...draft, cqsMapping: emptyCqsMapping() }));
  });
});

it("detects instructor placeholders in matrix headings without overriding manual decisions", () => {
 const source = [{externalId:"group",text:"Group"},{externalId:"i2",text:"Instructor 2"},{externalId:"i3",text:"Instructor 3"},
  {externalId:"q2",text:"Ability to communicate",sourceContext:{matrix:{text:"Rate <strong>{instructor2}</strong>"}}},
  {externalId:"q3",text:"How was {instructor3}?"},{externalId:"ambiguous",text:"{instructor2} and {instructor3}"}];
 const draft = {...emptyCqsMapping(),groupQuestion:"group",courseQuestions:["ambiguous"]};
 const detected = detectCqsInstructors(draft,source);
 expect(detected.instructors[1]).toEqual({nameQuestion:"i2",questionIds:["q2"]});
 expect(detected.instructors[2]).toEqual({nameQuestion:"i3",questionIds:["q3"]});
 expect(detected.courseQuestions).toEqual(["ambiguous"]);
 expect(detectCqsInstructors(detected,source)).toBe(detected);
 const removed = {...detected,instructors:detected.instructors.map((item,index) => index===1 ? {...item,questionIds:[]} : item)};
 expect(detectCqsInstructors(removed,source)).toBe(removed);
 const noIdentity = detectCqsInstructors({...emptyCqsMapping(),groupQuestion:"group",courseQuestions:["ambiguous"]},source.filter(question => question.externalId !== "i2"));
 expect(noIdentity.instructors[1]?.questionIds).toEqual([]);
});
it("accepts a course quality survey without instructors", () => {
 const noInstructors = {...emptyCqsMapping(),groupQuestion:"group",courseQuestions:["general"],instructors:[]};
 expect(CqsMappingSchema.safeParse(noInstructors).success).toBe(true);
 expect(cqsMappingIssues(noInstructors,questions.map(q => q.externalId))).toEqual([]);
});


it("renders CQS configuration in English while preserving source question text", () => {
 vi.stubGlobal("localStorage", { getItem: () => "en", setItem: () => {} });
 try {
  const html = renderToStaticMarkup(<I18nProvider><CqsMappingEditor value={mapping} questions={questions} onChange={() => {}} /></I18nProvider>);
  expect(html).toContain("Group or course");
  expect(html).toContain("Course evaluation");
  expect(html).toContain("Select all visible");
  expect(html).not.toContain("Selecciona una pregunta");
  expect(html).toContain("general");
 } finally { vi.unstubAllGlobals(); }
});
