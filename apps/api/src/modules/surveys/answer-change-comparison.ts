import { JotformPayloadSchema } from "./surveys.schema.js";
import { liftIdentifiers, normalizeJotform } from "./surveys.service.js";

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)]));
  return value;
}
/** Compare answers rather than remote timestamps or API metadata; ambiguous inputs are never assumed equal. */
export function sameJotformAnswers(saved: unknown, remote: unknown): boolean {
  const previous = JotformPayloadSchema.safeParse(saved);
  const current = JotformPayloadSchema.safeParse(liftIdentifiers(normalizeJotform(remote)));
  if (!previous.success || !current.success || previous.data.unresolvedAnswers?.length || current.data.unresolvedAnswers?.length) return false;
  const signature = (answers: typeof previous.data.answers) => JSON.stringify(answers.map(item => [item.questionId, canonical(item.value)]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
  return signature(previous.data.answers) === signature(current.data.answers);
}
