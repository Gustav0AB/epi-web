import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { useState } from "react";
import { SubmissionContextReviewSchema, type CourseResponseDto } from "@epi/shared";
import { Button, Modal, TextField } from "@epi/ui";
import { surveyApi } from "./api";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";
export function CourseResponseContextModal({ response, onClose, onSaved }: { response: CourseResponseDto; onClose: () => void; onSaved: () => Promise<void> }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const [school, setSchool] = useState(response.context.school ?? ""); const [date, setDate] = useState(response.context.date ?? "");
  const [activity, setActivity] = useState(response.context.activity ?? ""); const [gender, setGender] = useState(response.context.gender ?? ""); const [age, setAge] = useState(String(response.context.age ?? ""));
  const [saving, setSaving] = useState(false); const [error, setError] = useState<string | null>(null);
  const input = { expectedRevision: response.contextRevision, context: { school, date, activity: activity || null, gender: gender || null, age: age === "" ? null : Number(age) } };
  async function save(reset = false) {
    setSaving(true); setError(null);
    try { await surveyApi.setSubmissionContext(response.id, response.contextRevision, reset ? null : input.context); await onSaved(); onClose(); }
    catch (error) { setError(error instanceof Error ? error.message : "No se pudo guardar"); } finally { setSaving(false); }
  }
  const original = (value: unknown) => typeof value === "string" ? value : JSON.stringify(value) ?? "—";
  return <Modal open width="60rem" title={sgeTranslate("languageAudit.205")} onClose={() => { if (!saving) onClose(); }} footer={<><Button variant="secondary" disabled={saving} onClick={onClose}>{translateScreen("unregistered.cancel")}</Button><Button variant="secondary" disabled={saving} onClick={() => void save(true)}>{sgeTranslate("languageAudit.206")}</Button><Button loading={saving} disabled={!SubmissionContextReviewSchema.safeParse(input).success} onClick={() => void save()}>{sgeTranslate("languageAudit.207")}</Button></>}>
    <p className="mb-3 text-sm">{response.remoteId} · {response.instrument} · v{response.version}{sgeTranslate("languageAudit.208")}</p>
    <div className="grid gap-3 sm:grid-cols-2"><TextField label={sgeTranslate("languageAudit.209")} value={school} maxLength={200} onChange={event => setSchool(event.target.value)} /><TextField label={sgeTranslate("languageAudit.210")} value={activity} maxLength={200} onChange={event => setActivity(event.target.value)} /><TextField label={sgeTranslate("languageAudit.211")} type="date" value={date} onChange={event => setDate(event.target.value)} /><TextField label={sgeTranslate("languageAudit.212")} value={gender} maxLength={200} onChange={event => setGender(event.target.value)} /><TextField label={sgeTranslate("languageAudit.213")} type="number" min={0} step={1} value={age} onChange={event => setAge(event.target.value)} /></div>
    <details className="mt-3"><summary>{sgeTranslate("languageAudit.214")}</summary><div className="space-y-1 whitespace-pre-wrap break-words text-sm"><p>{sgeTranslate("languageAudit.215")}{" "}{response.context.originalSchool ?? "—"}</p><p>{sgeTranslate("languageAudit.216")}{" "}{response.context.submittedAt ?? "—"}</p><p>{sgeTranslate("languageAudit.217")}{" "}{response.context.dateSource === "manual" ? "Confirmación manual" : response.context.dateSource === "school_field" ? "Fecha en Escuela/Grupo" : response.context.dateSource === "submitted_at" ? "Fecha de envío con zona definida" : "Pendiente de revisión"}</p><p>{sgeTranslate("languageAudit.218")}{" "}{original(response.context.originalGender)}</p><p>{sgeTranslate("languageAudit.219")}{" "}{original(response.context.originalAge)}</p></div></details>
    {error && <p role="alert" className="text-danger">{error}</p>}
  </Modal>;
}
