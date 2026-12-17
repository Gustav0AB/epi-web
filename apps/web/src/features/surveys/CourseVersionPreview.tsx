import { useEffect, useState } from "react";
import { Button, Dropdown, Modal, TextField } from "@epi/ui";
import { apiClient } from "../../lib/api-client";

type Candidate = { id: string; name: string; school: string; siteId: string; version: number; status: string };
type Version = { id: string; version: number; siteId: string; site: { name: string } };
type Preview = { previewHash: string; revision: number; courseId: string; name: string; compatible: boolean; reasons: string[] };

export function CourseVersionPreview({ formId, onClose }: { formId: string; onClose: () => void }) {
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
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "No se pudieron consultar los cursos"); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path]);
  const currentVersion = versions.find(version => version.id === target)?.version ?? 0;
  const eligible = courses.filter(course => course.siteId === versions.find(version => version.id === target)?.siteId && course.version < currentVersion);
  async function apply() {
    setLoading(true); setConfirm(false); setError(null); setOutcome(null);
    const failures: string[] = [], updated: string[] = [];
    for (let offset = 0; offset < selected.length; offset += 100) {
      const batch = selected.slice(offset, offset + 100);
      setProgress(`Verificando ${Math.min(offset + batch.length, selected.length)} de ${selected.length} cursos…`);
      let previews: Preview[];
      try { previews = (await apiClient.post<{ previews: Preview[] }>(`${path}/preview`, { targetDefinitionId: target, courseIds: batch })).previews; }
      catch (error) { failures.push(`No se pudo verificar un grupo de ${batch.length} cursos: ${error instanceof Error ? error.message : "Error desconocido"}`); continue; }
      for (const course of previews) {
        if (!course.compatible) { failures.push(`${course.name}: ${course.reasons.join(" · ") || "requiere revisión"}`); continue; }
        setProgress(`Actualizando cursos: ${updated.length + failures.length + 1} de ${selected.length}…`);
        try { await apiClient.post(`/api/surveys/courses/${encodeURIComponent(course.courseId)}/version`, { targetDefinitionId: target, expectedRevision: course.revision, previewHash: course.previewHash, reason: reason.trim() }); updated.push(course.courseId); }
        catch (error) { failures.push(`${course.name}: ${error instanceof Error ? error.message : "No se pudo actualizar"}`); }
      }
    }
    setOutcome(`${updated.length} cursos actualizados. ${selected.length - updated.length} no se actualizaron.`);
    if (failures.length) setError(failures.join(" · "));
    setCourses(current => current.filter(course => !updated.includes(course.id)));
    setSelected(current => current.filter(id => !updated.includes(id)));
    setProgress(null); setLoading(false);
  }
  return <><Modal open title="Actualizar versión de cursos" onClose={() => { if (!loading) onClose(); }} footer={<><Button variant="secondary" disabled={loading} onClick={onClose}>Cerrar</Button><Button disabled={loading || !selected.length || reason.trim().length < 5} onClick={() => setConfirm(true)}>Actualizar versión</Button></>}>
    <div className="space-y-3 text-sm">
      <p>Selecciona la versión y los cursos que deseas actualizar. Los reportes publicados se conservan; los cursos publicados vuelven a revisión.</p>
      {progress && <p role="status">{progress}</p>}{error && <p role="alert" className="text-danger">{error}</p>}{outcome && <p role="status">{outcome}</p>}
      <Dropdown label="Versión de destino" value={target} options={versions.map(version => ({ value: version.id, label: `${version.site.name} · Versión ${version.version}` }))} onChange={value => { setTarget(value); setSelected([]); }} />
      <Button variant="secondary" size="sm" disabled={loading || !eligible.length} onClick={() => setSelected(selected.length === eligible.length ? [] : eligible.map(course => course.id))}>{selected.length === eligible.length && selected.length ? "Deseleccionar todos" : "Seleccionar todos"}</Button>
      <div className="max-h-56 overflow-y-auto space-y-2">{eligible.map(course => <label key={course.id} className="flex items-center gap-2"><input type="checkbox" checked={selected.includes(course.id)} disabled={loading} onChange={event => setSelected(current => event.target.checked ? [...current, course.id] : current.filter(id => id !== course.id))} /><span>{course.name} · {course.school} · v{course.version}{course.status === "COMPLETED" ? " · publicado" : ""}</span></label>)}</div>
      {!loading && !eligible.length && <p>No hay cursos en versiones anteriores para esta selección.</p>}
      <TextField label="Motivo de la actualización" value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} />
      <p>Los cursos que tengan incompatibilidades no se actualizarán; se mostrará el motivo.</p>
    </div>
  </Modal>
  <Modal open={confirm} title="Confirmar actualización" onClose={() => setConfirm(false)} footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>Cancelar</Button><Button onClick={() => void apply()}>Actualizar versión</Button></>}><p>Se intentará actualizar {selected.length} cursos a la versión {currentVersion}. El cambio se registrará con el motivo indicado.</p></Modal></>;
}
