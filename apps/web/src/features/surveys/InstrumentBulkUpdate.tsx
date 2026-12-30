import { useEffect, useState } from "react";
import { Button, Modal } from "@epi/ui";
import { apiClient } from "../../lib/api-client";
import { useI18n } from "../../lib/i18n";

type Action = "refresh" | "version";
type Preview = { instrument: string; latestVersion: number; fingerprint: string; responses: number; courses: number; published: number };
type RefreshResult = { total: number; updated: number; pending: number; errors: number; skipped: number; publishedSkipped?: number; details?: { submissionId: string; reason: string }[] };
type VersionResult = { coursesUpdated: number; responsesUpdated: number; skippedPublished: number; issues: { course: string; reason: string }[]; unassigned: { total: number; updated: number; published: number; pending: number; errors: number } | null };
export function InstrumentBulkUpdate({ request, onClose, onChanged }: { request: { formId: string; action: Action } | null; onClose: () => void; onChanged: () => void }) {
 const { t } = useI18n(); const [preview, setPreview] = useState<Preview | null>(null); const [includePublished, setIncludePublished] = useState(false); const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(false); const [error, setError] = useState(""); const [result, setResult] = useState<RefreshResult | VersionResult | null>(null); const [reload, setReload] = useState(0);
 useEffect(() => {
  let active = true; setPreview(null); setError(""); setResult(null); setIncludePublished(false);
  if (!request) return; setLoading(true);
  void apiClient.get<Preview>(`/api/surveys/jotform/forms/${encodeURIComponent(request.formId)}/bulk-update`).then(value => { if (active) setPreview(value); }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : t("bulkInstrument.loadError")); }).finally(() => { if (active) setLoading(false); });
  return () => { active = false; };
 }, [request?.formId, request?.action, reload]);
 async function run() {
  if (!request || !preview || busy) return; setBusy(true); setError("");
  try { const value = await apiClient.post<RefreshResult | VersionResult>(`/api/surveys/jotform/forms/${encodeURIComponent(request.formId)}/bulk-update`, { action: request.action, includePublished, fingerprint: preview.fingerprint }); setResult(value); onChanged(); }
  catch (reason) { setError(reason instanceof Error ? reason.message : t("bulkInstrument.runError")); }
  finally { setBusy(false); }
 }
 const version = request?.action === "version";
 const title = version ? t("bulkInstrument.versionTitle") : t("jotformCatalog.refreshResponses");
 return <Modal open={!!request} title={title} onClose={() => { if (!busy) onClose(); }} footer={<><Button variant="secondary" disabled={busy} onClick={onClose}>{result ? t("bulkInstrument.close") : t("common.cancel")}</Button>{!result && <Button loading={busy} disabled={busy || loading || !preview || version && preview.latestVersion < 2} onClick={() => void run()}>{t("bulkInstrument.continue")}</Button>}</>}>
  {loading && <p role="status">{t("bulkInstrument.loading")}</p>}
  {preview && !result && <div className="space-y-3"><p className="font-semibold">{preview.instrument} · v{preview.latestVersion}</p><p>{t(version ? "bulkInstrument.versionHelp" : "bulkInstrument.refreshHelp")}</p><p>{t("bulkInstrument.affected").replace("{responses}", String(preview.responses)).replace("{courses}", String(preview.courses))}</p>{version && preview.latestVersion < 2 && <p role="status">{t("bulkInstrument.noNewVersion")}</p>}{preview.published > 0 && <div className="rounded border border-amber-400 bg-amber-50 p-3"><p>{t("bulkInstrument.publishedWarning").replace("{count}", String(preview.published))}</p><label className="mt-2 flex items-start gap-2"><input type="checkbox" checked={includePublished} onChange={event => setIncludePublished(event.target.checked)} />{t("bulkInstrument.includePublished")}</label><p className="mt-2 text-sm">{t("bulkInstrument.publicationNote")}</p></div>}<p className="text-sm">{t("bulkInstrument.partialNote")}</p></div>}
  {busy && <p role="status" className="mt-3">{t("bulkInstrument.running")}</p>}
  {result && ("coursesUpdated" in result ? <div className="space-y-2"><p role="status">{t("bulkInstrument.versionSummary").replace("{courses}", String(result.coursesUpdated)).replace("{responses}", String(result.responsesUpdated)).replace("{skipped}", String(result.skippedPublished))}</p>{result.unassigned && <p>{t("bulkInstrument.unassignedSummary").replace("{updated}", String(result.unassigned.updated)).replace("{pending}", String(result.unassigned.pending + result.unassigned.errors + result.unassigned.published))}</p>}{result.issues.length > 0 && <><p>{t("bulkInstrument.needsReview")}</p><ul className="max-h-48 list-disc overflow-auto pl-5">{result.issues.map((issue, i) => <li key={`${issue.course}-${i}`}>{issue.course}: {issue.reason}</li>)}</ul></>}</div> : <div className="space-y-2"><p role="status">{t("bulkInstrument.refreshSummary").replace("{total}", String(result.total)).replace("{updated}", String(result.updated + result.pending)).replace("{skipped}", String(result.skipped)).replace("{errors}", String(result.errors))}</p>{!!result.publishedSkipped && <p>{t("bulkInstrument.protectedSkipped").replace("{count}", String(result.publishedSkipped))}</p>}{!!result.details?.length && <><p>{t("bulkInstrument.needsReview")}</p><ul className="max-h-48 list-disc overflow-auto pl-5">{result.details.map((item, i) => <li key={`${item.submissionId}-${i}`}>{item.submissionId}: {item.reason}</li>)}</ul></>}</div>)}
  {error && <div role="alert" className="mt-3 text-danger"><p>{error}</p>{!busy && <Button size="sm" variant="secondary" onClick={() => setReload(value => value + 1)}>{t("bulkInstrument.reload")}</Button>}</div>}
 </Modal>;
}
