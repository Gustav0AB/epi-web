import { useEffect, useState } from "react";
import type { CourseSubmissionDto, SurveyGroupSearchRow } from "@epi/shared";
import { Button, Dropdown, Modal, Skeleton, TextField } from "@epi/ui";
import { useI18n } from "../../lib/i18n";
import { surveyApi } from "./api";

type BatchRow = { source: SurveyGroupSearchRow; responses: CourseSubmissionDto[]; schools: string[]; school: string; isOpenPublic: boolean; participants: string; status: "ready" | "error" | "saved"; message: string };
const schoolsFrom = (responses: CourseSubmissionDto[]) => [...new Set(responses.filter(row => !row.reviewExcluded).map(row => row.confirmedContext?.school ?? row.schoolContext?.school).filter((name): name is string => !!name?.trim()))].sort((a,b) => a.localeCompare(b));
export function batchRowValid(row: Pick<BatchRow, "responses" | "school" | "schools" | "isOpenPublic" | "participants">) {
 const n = Number(row.participants);
 return Number.isSafeInteger(n) && n >= 1 && n <= 2147483647 && (row.isOpenPublic || row.schools.includes(row.school)) && row.responses.some(item => !item.reviewExcluded && item.surveyMoment === "PRE") && row.responses.some(item => !item.reviewExcluded && item.surveyMoment === "POST") && row.responses.length <= 2000;
}
export function CourseBatchReviewModal({ groups, onClose, onChanged }: { groups: SurveyGroupSearchRow[] | null; onClose: () => void; onChanged: () => void }) {
 const { lang } = useI18n(); const en = lang === "en";
 const [rows, setRows] = useState<BatchRow[]>([]); const [loading, setLoading] = useState(false); const [saving, setSaving] = useState(false);
 useEffect(() => {
  if (!groups) return; let cancelled = false; setRows([]); setLoading(true);
  void (async () => {
   const loaded: BatchRow[] = [];
   for (let index = 0; index < groups.length; index += 5) {
    const part = await Promise.all(groups.slice(index, index + 5).map(async source => {
     try {
      if (!source.siteId) throw new Error(en ? "Site is missing." : "Falta el sitio.");
      const responses = await surveyApi.courseDetail({ groupId: source.courseId ?? source.id, siteId: source.siteId, school: source.school.slice(0,500), date: source.date });
      if (!responses.length) throw new Error(en ? "No responses found. Refresh and review this course." : "No se encontraron respuestas. Actualiza y revisa este curso.");
      const schools = schoolsFrom(responses); const participants = source.confirmedParticipants ?? responses.filter(item => !item.reviewExcluded && item.surveyMoment === "PRE").length;
      return { source, responses, schools, school: schools.length === 1 ? schools[0]! : "", isOpenPublic: !!source.isOpenPublic, participants: participants ? String(participants) : "", status: "ready" as const, message: "" };
     } catch (error) { return { source, responses: [], schools: [], school: "", isOpenPublic: !!source.isOpenPublic, participants: "", status: "error" as const, message: error instanceof Error ? error.message : (en ? "Could not load responses." : "No se pudieron cargar las respuestas.") }; }
    }));
    loaded.push(...part);
   }
   if (!cancelled) { setRows(loaded); setLoading(false); }
  })();
  return () => { cancelled = true; };
 }, [groups, en]);
 function update(id: string, patch: Partial<BatchRow>) { setRows(current => current.map(row => row.source.id === id ? { ...row, ...patch } : row)); }
 async function save() {
  setSaving(true); let changed = false;
  for (const row of rows) {
   if (row.status === "saved" || !batchRowValid(row)) continue;
   try {
    await surveyApi.confirmCourseSelection(Number(row.participants), row.responses.map(response => ({ id: response.id, contextRevision: response.contextRevision })), row.isOpenPublic ? "" : row.school, row.isOpenPublic);
    changed = true; update(row.source.id, { status: "saved", message: en ? "Course reviewed." : "Curso revisado." });
   } catch (error) { update(row.source.id, { status: "error", message: error instanceof Error ? error.message : (en ? "Could not confirm this course." : "No se pudo confirmar este curso.") }); }
  }
  if (changed) onChanged(); setSaving(false);
 }
 const pending = rows.filter(row => row.status !== "saved");
 const valid = pending.length > 0 && pending.every(batchRowValid);
 return <Modal open={!!groups} width="72rem" title={en ? "Complete courses" : "Completar cursos"} onClose={() => { if (!saving) onClose(); }} footer={<><Button variant="secondary" disabled={saving} onClick={onClose}>{en ? "Close" : "Cerrar"}</Button><Button loading={saving} disabled={loading || !valid} onClick={() => void save()}>{en ? "Confirm courses" : "Confirmar cursos"} ({pending.length})</Button></>}>
  <div className="space-y-4"><p className="text-sm">{en ? "Check each course before confirming. Successfully confirmed courses will be marked reviewed; reports can be published afterward. Courses are processed individually." : "Revisa cada curso antes de confirmar. Los cursos confirmados quedarán como revisados; sus reportes se publican después. Cada curso se procesa por separado."}</p>
  {loading && <Skeleton />}
  {!loading && rows.map((row, index) => { const readonly = row.status === "saved" || saving; const pre = row.responses.filter(item => !item.reviewExcluded && item.surveyMoment === "PRE").length; const post = row.responses.filter(item => !item.reviewExcluded && item.surveyMoment === "POST").length; return <section key={row.source.id} className="space-y-3 rounded-lg border p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{row.source.courseName || row.source.school || `${en ? "Course" : "Curso"} ${index + 1}`}</h3><p className="text-sm text-gray-500">{(row.source.dates ?? [row.source.date]).join(", ")} · Pre {pre} · Post {post}</p></div>{!saving && row.status !== "saved" && <Button size="sm" variant="ghost" onClick={() => setRows(current => current.filter(item => item.source.id !== row.source.id))}>{en ? "Remove" : "Quitar"}</Button>}</div>
   <div className="grid items-start gap-3 md:grid-cols-3"><Dropdown id={`batch-type-${index}`} label={en ? "Course type" : "Tipo de curso"} disabled={readonly} value={row.isOpenPublic ? "public" : "school"} options={[{ value: "school", label: en ? "School / group" : "Escuela / grupo" }, { value: "public", label: en ? "Open to the public" : "Abierto al público" }]} onChange={value => update(row.source.id, { isOpenPublic: value === "public" })}/><Dropdown id={`batch-school-${index}`} label={en ? "Main school" : "Escuela principal"} disabled={readonly || row.isOpenPublic} value={row.school} options={[{ value: "", label: en ? "Select a school" : "Selecciona una escuela" }, ...row.schools.map(value => ({ value, label: value }))]} onChange={school => update(row.source.id, { school })}/><TextField id={`batch-participants-${index}`} label={en ? "Total participants" : "Total de alumnos"} type="number" min={1} step={1} disabled={readonly} value={row.participants} onChange={event => update(row.source.id, { participants: event.target.value })}/></div>
   {row.status === "saved" ? <p role="status" className="text-sm text-green-700">{row.message}</p> : <>{row.message && <p role="alert" className="text-sm text-danger">{row.message}</p>}{(!pre || !post) && <p className="text-sm text-amber-700">{en ? "This course needs valid Pre and Post responses; review it separately." : "Este curso necesita respuestas válidas Pre y Post; revísalo por separado."}</p>}{row.responses.length > 2000 && <p className="text-sm text-amber-700">{en ? "More than 2,000 responses; review this course separately." : "Más de 2,000 respuestas; revisa este curso por separado."}</p>}</>}
  </section>; })}
  {!loading && !rows.length && <p>{en ? "No courses selected." : "No hay cursos seleccionados."}</p>}</div>
 </Modal>;
}
