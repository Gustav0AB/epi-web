import { courseResultsAnswers, type ResultsDefinition, type ResultsReceipt } from "./course-results.js";

/** Identifiers are external Jotform IDs, including the expanded ID of a matrix row. */
import { cqsMappingIssues, type CqsMapping } from "@epi/shared";
export type { CqsMapping } from "@epi/shared";
export type CqsObservation = {
  group: string;
  participantType: string;
  courseAnswers: { questionId: string; values: unknown[] }[];
  professionalDevelopmentAnswers: { questionId: string; values: unknown[] }[];
  instructors: { slot: number; name: string; answers: { questionId: string; values: unknown[] }[] }[];
};

function singleText(values: unknown[]): string | null {
  return values.length === 1 && typeof values[0] === "string" && values[0].trim() ? values[0].trim() : null;
}
function instructorKey(name: string) {
  return name.normalize("NFKC").replace(/\s+/g, " ").trim().toLocaleLowerCase("und");
}

/** Extracts candidates only; identity and course membership must be confirmed separately. */
export function extractCqsObservations(definition: ResultsDefinition, receipts: ResultsReceipt[], mapping: CqsMapping) {
  if (definition.instrumentKind !== "CQS") throw new Error("El instrumento debe ser de calidad.");
  const issues = cqsMappingIssues(mapping, definition.questions.map(question => question.externalId));
  if (issues.length) throw new Error(issues.join(" "));
  const observations: CqsObservation[] = [];
  const review = { excluded: 0, contextPending: 0, otherDefinition: 0, wrongMoment: 0, invalidSource: 0, missingIdentifiers: 0, ambiguousInstructor: 0 };
  for (const receipt of receipts) {
    if (receipt.definition.id !== definition.id) { review.otherDefinition++; continue; }
    if (receipt.excluded) { review.excluded++; continue; }
    if (receipt.contextPending) { review.contextPending++; continue; }
    if (receipt.moment !== "CQS") { review.wrongMoment++; continue; }
    const answers = courseResultsAnswers(receipt.rawJsonData, definition);
    if (!answers) { review.invalidSource++; continue; }
    const group = singleText(answers.get(mapping.groupQuestion) ?? []);
    const participantType = mapping.participantTypeQuestion ? singleText(answers.get(mapping.participantTypeQuestion) ?? []) : "Sin especificar";
    if (!group || !participantType) { review.missingIdentifiers++; continue; }
    const instructors: CqsObservation["instructors"] = [];
    let ambiguous = false;
    for (const [index, instructor] of mapping.instructors.entries()) {
      if (!instructor.nameQuestion) continue;
      const nameValues = answers.get(instructor.nameQuestion) ?? [];
      const name = singleText(nameValues);
      const items = instructor.questionIds.map(questionId => ({ questionId, values: answers.get(questionId) ?? [] }));
      if (!name) {
        if (nameValues.some(value => value != null && value !== "") || items.some(item => item.values.some(value => value != null && value !== ""))) ambiguous = true;
        continue;
      }
      instructors.push({ slot: index + 1, name, answers: items });
    }
    if (new Set(instructors.map(item => instructorKey(item.name))).size !== instructors.length) ambiguous = true;
    if (ambiguous) { review.ambiguousInstructor++; continue; }
    observations.push({ group, participantType, courseAnswers: mapping.courseQuestions.map(questionId => ({ questionId, values: answers.get(questionId) ?? [] })), professionalDevelopmentAnswers: (mapping.professionalDevelopmentQuestions ?? []).map(questionId => ({ questionId, values: answers.get(questionId) ?? [] })), instructors });
  }
  return { observations, review };
}
