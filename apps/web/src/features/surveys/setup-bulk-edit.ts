import type { SurveySetupQuestion } from "@epi/shared";
import { applyBulkRole } from "./setup-bulk-role";

type Question = SurveySetupQuestion & { options: string[] };
type Changes = { type?: SurveySetupQuestion["type"]; role?: NonNullable<SurveySetupQuestion["role"]>; classification?: { category: string; subcategory: string }; review?: "reviewed" | "pending" };

export function toggleVisibleQuestions(selected: string[], visible: string[]): string[] {
  if (!visible.length) return selected;
  const visibleSet = new Set(visible);
  return visible.every(id => selected.includes(id))
    ? selected.filter(id => !visibleSet.has(id))
    : [...new Set([...selected, ...visible])];
}

export function applyBulkEdits(questions: Question[], ids: string[], changes: Changes, issue: (question: Question, all: Question[]) => string | null, sourceIsOpenText: (question: Question) => boolean = () => false) {
  const selected = questions.filter(question => ids.includes(question.externalId));
  const roleResult = changes.role ? applyBulkRole(questions, ids, changes.role) : { changed: selected, skipped: 0, error: null };
  if (roleResult.error) return { changed: [] as Question[], skipped: selected.length, pending: 0, error: roleResult.error };
  let skipped = roleResult.skipped;
  const candidates = roleResult.changed.flatMap(question => {
    if (changes.type === "OPEN_TEXT" && changes.role === "SCORED") { skipped++; return []; }
    if (changes.type && sourceIsOpenText(question) && changes.type !== "OPEN_TEXT") { skipped++; return []; }
    if (changes.classification && ((question.role ?? "SCORED") !== "SCORED" || question.type === "OPEN_TEXT")) { skipped++; return []; }
    return [{ ...question, ...(changes.type ? { type: changes.type, ...(changes.type === "OPEN_TEXT" ? { weight: null, role: (question.role ?? "SCORED") === "SCORED" ? "INFORMATIONAL" as const : question.role } : {}) } : {}), ...(changes.role && changes.role !== "SCORED" ? { weight: null } : {}), ...(changes.classification ? { classification: changes.classification } : {}) }];
  });
  const all = questions.map(question => candidates.find(item => item.externalId === question.externalId) ?? question);
  const changed = candidates.map(question => ({ ...question, setupReviewed: changes.review === "reviewed" ? !issue(question, all) : changes.review === "pending" ? false : !!question.setupReviewed && !issue(question, all) }));
  const pending = changed.filter(question => !question.setupReviewed).length;
  return { changed, skipped, pending, error: null };
}
