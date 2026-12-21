import { useEffect, useState } from "react";
import { Button, Dropdown, Modal, TextField } from "@epi/ui";
import { useI18n } from "../../lib/i18n";
import { apiClient } from "../../lib/api-client";

type Candidate = { id: string; name: string; school: string; siteId: string; version: number; status: string };
type Version = { id: string; version: number; siteId: string; site: { name: string } };
type Preview = { previewHash: string; revision: number; courseId: string; name: string; compatible: boolean; reasons: string[] };

export function CourseVersionPreview({ formId, onClose }: { formId: string; onClose: () => void }) {
  const { t } = useI18n();
  const [versions, setVersions] = useState<Version[]>([]);
  const [courses, setCourses] = useState<Candidate[]>([]);
  const [target, setTarget] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<string | null>(null);
  const path = `/api/surveys/jotform/forms/${encodeURIComponent(formId)}/course-versions`;
  useEffect(() => {
    let active = true;
    void apiClient.get<{ versions: Version[]; courses: Candidate[] }>(path).then(data => {
      if (active) { setVersions(data.versions); setCourses(data.courses); setTarget(data.versions[0]?.id ?? ""); }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : t("version.loadError")); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path]);
  const currentVersion = versions.find(version => version.id === target)?.version ?? 0;
  const eligible = courses.filter(course => course.siteId === versions.find(version => version.id === target)?.siteId && course.version < currentVersion);
  async function apply() {
    setLoading(true); setConfirm(false); setError(null); setOutcome(null);
    const failures: string[] = [], updated: string[] = [];
    for (let offset = 0; offset < selected.length; offset += 100) {
      const batch = selected.slice(offset, offset + 100);
      setProgress(t("version.checking").replace("{done}", String(Math.min(offset + batch.length, selected.length))).replace("{total}", String(selected.length)));
      let previews: Preview[];
      try { previews = (await apiClient.post<{ previews: Preview[] }>(`${path}/preview`, { targetDefinitionId: target, courseIds: batch })).previews; }
      catch (error) { failures.push(`${t("version.checkError").replace("{count}", String(batch.length))}: ${error instanceof Error ? error.message : t("version.unknownError")}`); continue; }
      for (const course of previews) {
        if (!course.compatible) { failures.push(`${course.name}: ${course.reasons.join(" · ") || t("version.review")}`); continue; }
        setProgress(t("version.updating").replace("{done}", String(updated.length + failures.length + 1)).replace("{total}", String(selected.length)));
        try { await apiClient.post(`/api/surveys/courses/${encodeURIComponent(course.courseId)}/version`, { targetDefinitionId: target, expectedRevision: course.revision, previewHash: course.previewHash, reason: reason.trim() }); updated.push(course.courseId); }
        catch (error) { failures.push(`${course.name}: ${error instanceof Error ? error.message : t("version.updateError")}`); }
      }
    }
    setOutcome(t("version.outcome").replace("{updated}", String(updated.length)).replace("{notUpdated}", String(selected.length - updated.length)));
    if (failures.length) setError(failures.join(" · "));
    setCourses(current => current.filter(course => !updated.includes(course.id)));
    setSelected(current => current.filter(id => !updated.includes(id)));
    setProgress(null); setLoading(false);
  }
  return <><Modal open title={t("version.title")} onClose={() => { if (!loading) onClose(); }} footer={<><Button variant="secondary" disabled={loading} onClick={onClose}>{t("version.close")}</Button><Button disabled={loading || !selected.length || reason.trim().length < 5} onClick={() => setConfirm(true)}>{t("version.update")}</Button></>}>
    <div className="space-y-3 text-sm">
      <p>{t("version.explanation")}</p>
      {progress && <p role="status">{progress}</p>}{error && <p role="alert" className="text-danger">{error}</p>}{outcome && <p role="status">{outcome}</p>}
      <Dropdown label={t("version.target")} value={target} options={versions.map(version => ({ value: version.id, label: `${version.site.name} · ${t("version.version")} ${version.version}` }))} onChange={value => { setTarget(value); setSelected([]); }} />
      <Button variant="secondary" size="sm" disabled={loading || !eligible.length} onClick={() => setSelected(selected.length === eligible.length ? [] : eligible.map(course => course.id))}>{selected.length === eligible.length && selected.length ? t("version.deselect") : t("version.select")}</Button>
      <div className="max-h-56 overflow-y-auto space-y-2">{eligible.map(course => <label key={course.id} className="flex items-center gap-2"><input type="checkbox" checked={selected.includes(course.id)} disabled={loading} onChange={event => setSelected(current => event.target.checked ? [...current, course.id] : current.filter(id => id !== course.id))} /><span>{course.name} · {course.school} · v{course.version}{course.status === "COMPLETED" ? ` · ${t("version.published")}` : ""}</span></label>)}</div>
      {!loading && !eligible.length && <p>{t("version.none")}</p>}
      <TextField label={t("version.reason")} value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} />
      <p>{t("version.incompatible")}</p>
    </div>
  </Modal>
  <Modal open={confirm} title={t("version.confirm")} onClose={() => setConfirm(false)} footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>{t("i18nPass.cancelar_3")}</Button><Button onClick={() => void apply()}>{t("version.update")}</Button></>}><p>{t("version.confirmText").replace("{count}", String(selected.length)).replace("{version}", String(currentVersion))}</p></Modal></>;
}
