import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { cqsMappingIssues, CqsMappingSchema } from "@epi/shared";
import { CqsMappingEditor, emptyCqsMapping } from "../features/surveys/CqsMappingEditor";
import { editableDraft } from "../features/surveys/JotformFormsCatalog";

const questions = ["group", "role", "one", "two", "q1", "q2", "general"].map(externalId => ({ externalId, text: externalId }));
const mapping = { groupQuestion: "group", participantTypeQuestion: "role", instructors: [{ nameQuestion: "one", questionIds: ["q1"] }, { nameQuestion: "two", questionIds: ["q2"] }], courseQuestions: ["general"] };
describe("CQS mapping", () => {
  it("allows drafts and validates identity, duplicate roles and missing questions on activation", () => {
    expect(CqsMappingSchema.safeParse(emptyCqsMapping()).success).toBe(true);
    expect(cqsMappingIssues(mapping, questions.map(q => q.externalId))).toEqual([]);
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
  it("renders the identification fields and detects unsaved mapping edits", () => {
    const html = renderToStaticMarkup(<CqsMappingEditor value={mapping} questions={questions} onChange={() => {}} />);
    expect(html).toContain("Grupo o curso"); expect(html).not.toContain("Tipo de participante"); expect(html).toContain("Identificación del instructor 2"); expect(html).toContain("Evaluación del curso"); expect(html).toContain("Professional Development"); expect(html).toContain("Usar en el reporte como"); expect(html).toContain("Satisfacción general");
    const draft = { siteId: null, type: "LOCAL" as const, instrumentName: "CQS", activityName: "Curso", instrumentKind: "CQS" as const };
    expect(editableDraft({ ...draft, cqsMapping: mapping })).not.toEqual(editableDraft({ ...draft, cqsMapping: emptyCqsMapping() }));
  });
});
