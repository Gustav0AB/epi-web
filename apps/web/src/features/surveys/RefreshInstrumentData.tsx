import { UpdateInstrumentVersion } from "./UpdateInstrumentVersion";
import { useState } from "react";
import { Button } from "@epi/ui";
import { useI18n } from "../../lib/i18n";
import { useAuthStore } from "../../store/auth.store";
import { surveyApi } from "./api";
import { migrationResult } from "./migration-result";

/** Jotform synchronization is instrument-wide and is restricted by the API to system admins. */
export function RefreshInstrumentData({ courseId, kind, definitionIds, onChanged }: { courseId: string; kind: "LEARNING" | "CQS"; definitionIds: string[]; onChanged: () => void }) {
  const { t } = useI18n();
  const role = useAuthStore(state => state.currentUser?.role);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  if (role !== "system_admin" || !definitionIds.length) return null;
  async function refresh() {
    setBusy(true); setMessage(""); setError("");
    let total = 0, updated = 0, pending = 0, errors = 0, skipped = 0;
    try {
      for (const id of [...new Set(definitionIds)]) {
        const result = await surveyApi.migrateResponses(id);
        total += result.total; updated += result.updated; pending += result.pending; errors += result.errors; skipped += result.skipped;
      }
      setMessage(migrationResult({ total, updated, pending, errors, skipped }, t).message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("cqs.refreshError"));
    } finally { onChanged(); setBusy(false); }
  }
  return <div className="space-y-1"><Button variant="secondary" loading={busy} disabled={busy} onClick={() => void refresh()}>{t("cqs.refreshAndRecalculate")}</Button>{" "}<UpdateInstrumentVersion courseId={courseId} kind={kind} onChanged={onChanged} /><p className="text-sm text-gray-600">{t("cqs.refreshScope")}</p>{message && <p role="status">{message}</p>}{error && <p role="alert" className="text-danger">{error}</p>}</div>;
}
