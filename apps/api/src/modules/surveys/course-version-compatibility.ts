import { SurveySetupQuestionSchema } from "@epi/shared";
import { JotformPayloadSchema } from "./surveys.schema.js";
import { expandMatrixAnswers } from "./matrix-answers.js";
import { resolveSurveyMoment } from "./survey-moment.js";

type VersionQuestion = { externalId: string; text: string; type: string; role: string; options: string[]; sourceContext: unknown; momentMappings: unknown };
type VersionDefinition = { questions: VersionQuestion[] };
type Receipt = { rawJsonData: unknown; surveyMoment: string; reviewMoment: string | null; reviewExcluded: boolean };

/** Inspección sin efectos: no intenta adivinar equivalencias de preguntas u opciones. */
export function inspectCourseVersion(source: VersionDefinition, target: VersionDefinition, receipts: Receipt[]) {
  const from = new Map(source.questions.map(question => [question.externalId, question]));
  const to = new Map(target.questions.map(question => [question.externalId, question]));
  const changed = source.questions.flatMap(question => {
    const next = to.get(question.externalId);
    if (!next) return [{ question: question.text, issue: "Pregunta eliminada de la nueva versión" }];
    const oldContext = SurveySetupQuestionSchema.shape.sourceContext.safeParse(question.sourceContext);
    const newContext = SurveySetupQuestionSchema.shape.sourceContext.safeParse(next.sourceContext);
    const oldMatrix = oldContext.success ? oldContext.data?.matrix : null;
    const newMatrix = newContext.success ? newContext.data?.matrix : null;
    if (question.type !== next.type || JSON.stringify(oldMatrix ?? null) !== JSON.stringify(newMatrix ?? null)) return [{ question: question.text, issue: "Cambió el tipo o la fila de matriz" }];
    if ((question.role !== "SCHOOL_GROUP" || next.role !== "SCHOOL_GROUP") && JSON.stringify(question.options) !== JSON.stringify(next.options)) return [{ question: question.text, issue: "Cambió el orden o contenido de las opciones" }];
    if (question.role !== next.role && ["MOMENT", "SCHOOL_GROUP", "ACTIVITY", "IDENTIFIER"].some(role => role === question.role || role === next.role)) return [{ question: question.text, issue: "Cambió una pregunta que identifica el contexto" }];
    return [];
  });
  const addedQuestions = target.questions.filter(question => !from.has(question.externalId) && !(question.sourceContext as { matrixParent?: boolean } | null)?.matrixParent);
  const added = addedQuestions.map(question => ({ id: question.externalId, question: question.text, withAnswers: 0, withoutAnswers: 0 }));
  const textChanges = source.questions.flatMap(question => { const next = to.get(question.externalId); return next && question.text !== next.text ? [{ before: question.text, after: next.text }] : []; });
  const issues = [...changed];
  let excluded = 0;
  for (const receipt of receipts) {
    if (receipt.reviewExcluded) excluded++;
    const parsed = JotformPayloadSchema.safeParse(receipt.rawJsonData);
    if (!parsed.success || parsed.data.unresolvedAnswers?.length) { issues.push({ question: "", issue: "Hay respuestas originales que requieren revisión" }); continue; }
    const expanded = expandMatrixAnswers(parsed.data.answers, target.questions, parsed.data.sourceAnswers);
    if (expanded.warnings.length) issues.push({ question: "", issue: "Hay respuestas de matriz que no se pueden relacionar sin ambigüedad" });
    for (const question of added) {
      const answer = expanded.answers.find(item => item.questionId === question.id)?.value;
      if (answer === undefined || answer === null || typeof answer === "string" && !answer.trim()) question.withoutAnswers++; else question.withAnswers++;
    }
    const moment = receipt.reviewMoment ?? resolveSurveyMoment({ ...parsed.data, answers: expanded.answers }, target.questions);
    if (moment !== receipt.surveyMoment) issues.push({ question: "", issue: "Cambiaría el momento Pre/Post de una respuesta" });
    for (const answer of expanded.answers) {
      const next = to.get(answer.questionId);
      if (!next || !next.options.length || answer.value === null || typeof answer.value === "string" && !answer.value.trim()) continue;
      if (next.role === "SCORED" && (typeof answer.value !== "string" && typeof answer.value !== "number" || !next.options.includes(String(answer.value)))) issues.push({ question: next.text, issue: "Una opción guardada no existe en la nueva versión" });
    }
  }
  return { compatible: issues.length === 0, total: receipts.length, excluded, added, textChanges, issues: [...new Map(issues.map(issue => [JSON.stringify(issue), issue])).values()] };
}
