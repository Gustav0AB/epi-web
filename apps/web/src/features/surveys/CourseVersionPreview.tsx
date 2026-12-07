import { formatDisplayNumber } from "../../shared/format-number";
import { useEffect, useState } from "react";
import { Button, Dropdown, Modal, TextField } from "@epi/ui";
import { apiClient } from "../../lib/api-client";

type Candidate = { id: string; name: string; school: string; siteId: string; version: number; status: string };
type Version = { id: string; version: number; siteId: string; site: { name: string } };
type Aggregate = { level: string; category: string | null; pre: number | null; post: number | null; change: number | null; issue: string | null };
type Preview = { previewHash: string; revision: number; courseId: string; name: string; school: string; sourceVersion: number; targetVersion: number; responses: number; excluded: number; added: { id: string; question: string; withAnswers: number; withoutAnswers: number }[]; textChanges: { before: string; after: string }[]; warnings: string[]; compatible: boolean; reasons: string[]; before: Aggregate[]; after: Aggregate[] };
const number = (value: number | null) => value === null ? "Sin datos" : `${formatDisplayNumber(value)}%`;

export function CourseVersionPreview({ formId, onClose }: { formId: string; onClose: () => void }) {
  const [versions, setVersions] = useState<Version[]>([]);
  const [courses, setCourses] = useState<Candidate[]>([]);
  const [target, setTarget] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [previews, setPreviews] = useState<Preview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<string | null>(null);
  const path = `/api/surveys/jotform/forms/${encodeURIComponent(formId)}/course-versions`;
  useEffect(() => {
    let active = true;
    void apiClient.get<{ versions: Version[]; courses: Candidate[] }>(path).then(data => {
      if (!active) return;
      setVersions(data.versions); setCourses(data.courses); setTarget(data.versions[0]?.id ?? "");
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "No se pudieron consultar los cursos"); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path]);
  const currentVersion = versions.find(version => version.id === target)?.version ?? 0;
  const eligible = courses.filter(course => course.siteId === versions.find(version => version.id === target)?.siteId && course.version < currentVersion);
  async function preview() {
    setLoading(true); setError(null); setPreviews(null);
    try {
      const all: Preview[] = [];
      for (let offset = 0; offset < selected.length; offset += 100) {
        setProgress(`Comparando ${Math.min(offset + 100, selected.length)} de ${selected.length} cursos…`);
        const result = await apiClient.post<{ previews: Preview[] }>(`${path}/preview`, { targetDefinitionId: target, courseIds: selected.slice(offset, offset + 100) });
        all.push(...result.previews);
      }
      setPreviews(all);
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo preparar la vista previa"); }
    finally { setProgress(null); setLoading(false); }
  }
  async function apply() {
    if (!previews) return;
    setLoading(true); setConfirm(false); setError(null); setOutcome(null);
    const eligible = previews.filter(course => course.compatible), failures: string[] = [], updated: string[] = [];
    for (const [index, course] of eligible.entries()) {
      setProgress(`Actualizando ${index + 1} de ${eligible.length} cursos…`);
      try { await apiClient.post(`/api/surveys/courses/${encodeURIComponent(course.courseId)}/version`, { targetDefinitionId: target, expectedRevision: course.revision, previewHash: course.previewHash, reason: reason.trim() }); updated.push(course.courseId); }
      catch (error) { failures.push(`${course.name}: ${error instanceof Error ? error.message : "No se pudo actualizar"}`); }
    }
    setOutcome(`${updated.length} cursos actualizados. ${failures.length} no pudieron actualizarse.`);
    if (failures.length) setError(failures.join(" · "));
    setCourses(current => current.filter(course => !updated.includes(course.id)));
    setSelected(current => current.filter(id => !updated.includes(id)));
    setPreviews(null); setProgress(null); setLoading(false);
  }
  return <><Modal open title="Revisar versiones de cursos" onClose={() => { if (!loading) onClose(); }} footer={<Button variant="secondary" disabled={loading} onClick={onClose}>Cerrar</Button>}>
    <div className="space-y-3 text-sm">
      <p>Selecciona una versión y los cursos para comparar sus resultados antes de actualizar. Las respuestas conservan su contenido original y las publicaciones anteriores se conservan. La compatibilidad técnica no valida la dirección de las escalas ni la metodología. La comparación incluye todas las categorías y fechas del curso, sin los filtros del reporte.</p>
      {progress && <p role="status">{progress}</p>}{error && <p role="alert" className="text-danger">{error}</p>}{outcome && <p role="status">{outcome}</p>}
      <Dropdown label="Versión de destino" value={target} options={versions.map(version => ({ value: version.id, label: `${version.site.name} · Versión ${version.version}` }))} onChange={value => { setTarget(value); setSelected([]); setPreviews(null); }} />
      <Button variant="secondary" size="sm" disabled={loading || !eligible.length} onClick={() => { setSelected(selected.length === eligible.length ? [] : eligible.map(course => course.id)); setPreviews(null); }}>{selected.length === eligible.length && selected.length ? "Deseleccionar todos" : "Seleccionar todos"}</Button>
      <div className="max-h-56 overflow-y-auto space-y-2">{eligible.map(course => <label key={course.id} className="flex items-center gap-2"><input type="checkbox" checked={selected.includes(course.id)} disabled={loading} onChange={event => { setSelected(current => event.target.checked ? [...current, course.id] : current.filter(id => id !== course.id)); setPreviews(null); }} /><span>{course.name} · {course.school} · v{course.version}{course.status === "COMPLETED" ? " · publicado" : ""}</span></label>)}</div>
      {!loading && !eligible.length && <p>No hay cursos en versiones anteriores para esta selección.</p>}
      <Button disabled={loading || !selected.length} onClick={() => void preview()}>Comparar cursos seleccionados</Button>
      {previews && previews.some(course => course.compatible) && <div className="space-y-2 rounded border p-3"><TextField label="Motivo de la actualización" value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} /><Button disabled={loading || reason.trim().length < 5} onClick={() => setConfirm(true)}>Actualizar {previews.filter(course => course.compatible).length} cursos compatibles</Button><p>Los cursos incompatibles se mantienen sin cambios. Los reportes publicados se conservan y el curso vuelve a revisión para generar una nueva publicación.</p></div>}
      {previews?.map(course => <section key={course.courseId} className="space-y-2 rounded border p-3"><h3 className="font-semibold">{course.name} · {course.school}</h3><p>Versión {course.sourceVersion} → {course.targetVersion} · {course.responses} respuestas · {course.excluded} excluidas</p><p>{course.compatible ? "Compatible para revisión" : "Requiere revisión"}</p>{course.reasons.map(reason => <p key={reason} className="text-amber-700">{reason}</p>)}{course.warnings.map(warning => <p key={warning} className="text-amber-700">{warning}</p>)}{course.added.length > 0 && <details><summary>Preguntas añadidas ({course.added.length})</summary><ul className="list-disc pl-5">{course.added.map(question => <li key={question.id}>{question.question} · {question.withAnswers} con respuesta, {question.withoutAnswers} sin respuesta</li>)}</ul></details>}{course.textChanges.length > 0 && <details><summary>Preguntas con texto modificado ({course.textChanges.length})</summary><ul className="list-disc pl-5">{course.textChanges.map((question, index) => <li key={index}>Antes: {question.before}<br />Después: {question.after}</li>)}</ul></details>}<div className="overflow-x-auto"><table className="w-full text-left"><thead><tr><th>Categoría</th><th>Pre actual</th><th>Post actual</th><th>Cambio actual</th><th>Pre nuevo</th><th>Post nuevo</th><th>Cambio nuevo</th></tr></thead><tbody>{[...new Map([...course.before, ...course.after].map(row => [`${row.level}:${row.category ?? ""}`, row])).values()].map(row => { const old = course.before.find(item => item.level === row.level && item.category === row.category); const next = course.after.find(item => item.level === row.level && item.category === row.category); return <tr key={`${row.level}-${row.category}`}><td>{row.category ?? "Índice"}</td><td>{number(old?.pre ?? null)}</td><td>{number(old?.post ?? null)}</td><td>{number(old?.change ?? null)}</td><td>{number(next?.pre ?? null)}</td><td>{number(next?.post ?? null)}</td><td>{number(next?.change ?? null)}</td></tr>; })}</tbody></table></div></section>)}
    </div>
  </Modal>
  <Modal open={confirm} title="Confirmar actualización" onClose={() => setConfirm(false)} footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>Cancelar</Button><Button onClick={() => void apply()}>Actualizar cursos</Button></>}><p>Se actualizarán {previews?.filter(course => course.compatible).length ?? 0} cursos compatibles a la versión {currentVersion}. El cambio se auditará con el motivo indicado y cada curso se actualiza por completo.</p></Modal></>;
}
