import { QuestionSourceContextSchema } from "@epi/shared";
import type { AnswerJson } from "./surveys.schema.js";

type Answer = { questionId: string; value: AnswerJson };
// Only labelled row objects are unambiguous; other formats stay in the original payload.
export function expandMatrixAnswers(answers: Answer[], questions: { externalId: string; sourceContext?: unknown; options?: string[] }[], sourceAnswers?: unknown) {
  const expanded = [...answers];
  const warnings: string[] = [];
  for (const question of questions) {
    const context = QuestionSourceContextSchema.safeParse(question.sourceContext);
    const matrix = context.success ? context.data.matrix : undefined;
    if (!matrix) continue;
    const parents = answers.filter(answer => answer.questionId === matrix.externalId);
    if (!parents.length) continue;
    const value = parents[0]!.value;
    const siblingCount = questions.filter(item => {
      const source = QuestionSourceContextSchema.safeParse(item.sourceContext);
      return source.success && source.data.matrix?.externalId === matrix.externalId;
    }).length;
    // Five-face Emoji Slider uses source codes 1,2,4,6,7, not ordinal 1..5.
    // Accept positional rows only when original Jotform metadata verifies the full row order.
    if (parents.length === 1 && Array.isArray(value) && value.length === siblingCount && sourceAnswers && typeof sourceAnswers === "object" && !Array.isArray(sourceAnswers)) {
      const sourceRows = Object.entries(sourceAnswers as Record<string, unknown>).filter(([key, item]) => item && typeof item === "object" && !Array.isArray(item) && (item as Record<string, unknown>).name === matrix.externalId && (!matrix.qid || key === matrix.qid));
      const source = sourceRows.length === 1 ? sourceRows[0]![1] as Record<string, unknown> : null;
      const labels = typeof source?.mrows === "string" ? source.mrows.split("|").map(row => row.trim()) : [];
      const siblings = questions.flatMap(item => { const parsed = QuestionSourceContextSchema.safeParse(item.sourceContext); const row = parsed.success ? parsed.data.matrix : undefined; return row?.externalId === matrix.externalId ? [row] : []; }).sort((a, b) => a.rowIndex - b.rowIndex);
      const codes = ["1", "2", "4", "6", "7"];
      const validRows = labels.length === siblings.length && siblings.every((row, index) => row.rowIndex === index && row.rowLabel === labels[index]);
      const validCodes = value.every(item => (typeof item === "string" || typeof item === "number") && codes.includes(String(item)));
      const sameSource = Array.isArray(source?.answer) && JSON.stringify(source.answer) === JSON.stringify(value);
      const knownOptions = !question.options || JSON.stringify(question.options) === JSON.stringify(["1", "2", "3", "4", "5"]);
      if (source?.inputType === "Emoji Slider" && String(source.emojiCount) === "5" && source.reverseSliderValues !== "Yes" && validRows && validCodes && sameSource && knownOptions && !expanded.some(answer => answer.questionId === question.externalId)) {
        expanded.push({ questionId: question.externalId, value: String(codes.indexOf(String(value[matrix.rowIndex])) + 1) }); continue;
      }
    }
    // Jotform can encode the sole row as the question text or the placeholder "0".
    if (parents.length === 1 && Array.isArray(value) && value.length === 1 && siblingCount === 1 && (matrix.rowLabel === matrix.text.trim() || (matrix.rowLabel === "0" && matrix.rowIndex === 0)) && !expanded.some(answer => answer.questionId === question.externalId)) {
      expanded.push({ questionId: question.externalId, value: value[0]! }); continue;
    }
    if (parents.length !== 1 || value === null || typeof value !== "object" || Array.isArray(value) || expanded.some(answer => answer.questionId === question.externalId)) {
      warnings.push(`Respuesta de matriz ambigua: ${matrix.text}`); continue;
    }
    if (Object.prototype.hasOwnProperty.call(value, matrix.rowLabel)) {
      const sourceRows = sourceAnswers && typeof sourceAnswers === "object" && !Array.isArray(sourceAnswers) ? Object.entries(sourceAnswers as Record<string, unknown>).filter(([key, item]) => item && typeof item === "object" && !Array.isArray(item) && (item as Record<string, unknown>).name === matrix.externalId && (!matrix.qid || key === matrix.qid)) : [];
      const source = sourceRows.length === 1 ? sourceRows[0]![1] as Record<string, unknown> : null;
      const answer = value[matrix.rowLabel]!;
      if (source?.inputType === "Emoji Slider" && answer !== null && answer !== "") {
        const labels = typeof source.mrows === "string" ? source.mrows.split("|").map(row => row.trim()) : [];
        const codes = ["1", "2", "4", "6", "7"];
        const valid = String(source.emojiCount) === "5" && source.reverseSliderValues !== "Yes" && labels[matrix.rowIndex] === matrix.rowLabel && JSON.stringify(source.answer) === JSON.stringify(value) && (!question.options || JSON.stringify(question.options) === JSON.stringify(["1", "2", "3", "4", "5"])) && (typeof answer === "string" || typeof answer === "number") && codes.includes(String(answer));
        if (!valid) { warnings.push(`Respuesta de matriz ambigua: ${matrix.text}`); continue; }
        expanded.push({ questionId: question.externalId, value: String(codes.indexOf(String(answer)) + 1) });
      } else expanded.push({ questionId: question.externalId, value: answer });
    }
  }
  return { answers: expanded, warnings: [...new Set(warnings)] };
}
