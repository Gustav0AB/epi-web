import type { AssistantMigrationProgress } from "@epi/shared";
import type { I18nKey } from "../../lib/i18n";
import es from "../../lib/locales/es.json";
type Translator = (key: I18nKey) => string;
const defaultTranslator: Translator = key => es[key];
const format = (text: string, values: Record<string, number>) => text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] === undefined ? match : String(values[key]));
export function migrationResult(result: { total: number; updated: number; pending: number; errors: number; skipped: number }, t: Translator = defaultTranslator) {
  const message = format(t("migration.summary"), { changes: result.updated + result.pending, total: result.total });
  const detail = format(t("migration.counts"), { skipped: result.skipped, pending: result.pending, errors: result.errors });
  return { message: message + detail, retry: result.errors > 0 };
}
export function migrationProgress(progress: AssistantMigrationProgress, t: Translator = defaultTranslator) {
  const running = progress.status === "RUNNING";
  const message = running && progress.phase === "DOWNLOADING" ? format(t("migration.downloading"), { total: progress.total })
    : running ? format(t("migration.processing"), { done: progress.updated + progress.pending + progress.errors + progress.skipped, total: progress.total })
    : progress.status === "FINISHED" ? migrationResult(progress, t).message
    : progress.status === "INTERRUPTED" ? t("migration.interrupted") + ((progress.autoAttempts ?? 0) >= 5 ? t("migration.exhausted") : "")
    : t("migration.idle");
  const review = progress.unlinkedCqs !== undefined && !running ? format(t("migration.unlinked"), { count: progress.unlinkedCqs }) : "";
  return { definitionId: progress.definitionId, running, retry: !running, message: message + review };
}
