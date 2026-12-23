import { useEffect, useMemo, useState } from "react";
import type { CourseSubmissionDto } from "@epi/shared";
import { Button, Dropdown, Modal, TextField } from "@epi/ui";
import { useI18n } from "../../lib/i18n";
import { submittedDay } from "./review-warnings";

type Correction = { id: string; activity?: string; date?: string; school?: string; moment?: "PRE" | "POST" };
type Group = { key: string; originalSchool: string; originalDate: string; originalActivity: string; originalMoment: string; school: string; date: string; moment: string; ids: string[] };
const validDate = (value: string) => submittedDay(value) === value;
export function groupCorrectionRows(rows: CourseSubmissionDto[]): Group[] {
 const groups = new Map<string, Group>();
 for (const row of rows) {
  const school = row.confirmedContext?.school ?? row.schoolContext?.school ?? "";
  const date = row.confirmedContext?.date ?? row.schoolContext?.groupingDate ?? row.schoolContext?.extractedDate ?? submittedDay(row.submittedAt) ?? "";
  const activity = row.confirmedContext?.activity ?? row.activityContext?.activity ?? "";
  const moment = row.surveyMoment;
  const key = JSON.stringify([school, date, activity, moment]);
  const item = groups.get(key) ?? { key, originalSchool: school, originalDate: date, originalActivity: activity, originalMoment: moment, school, date, moment, ids: [] };
  item.ids.push(row.id); groups.set(key, item);
 }
 return [...groups.values()];
}

export function CourseGroupingCorrection({ open, error, rows, saving, initialSchool, isOpenPublic, onClose, onApply }: { open: boolean; error: string; rows: CourseSubmissionDto[]; saving: boolean; initialSchool: string; isOpenPublic: boolean; onClose: () => void; onApply: (corrections: Correction[], school: string) => void }) {
 const { lang } = useI18n(); const en = lang === "en";
 const [groups, setGroups] = useState<Group[]>([]); const [activity, setActivity] = useState(""); const [customActivity, setCustomActivity] = useState(false); const [customDates, setCustomDates] = useState<string[]>([]); const [school, setSchool] = useState(""); const [stage, setStage] = useState<"edit" | "confirm">("edit");
 useEffect(() => { if (!open) return; const next = groupCorrectionRows(rows); const activities = [...new Set(next.map(group => group.originalActivity).filter(Boolean))]; setGroups(next); setActivity(activities.length === 1 ? activities[0]! : ""); setSchool(initialSchool); setCustomActivity(false); setCustomDates([]); setStage("edit"); }, [open, rows, initialSchool]);
 const activities = useMemo(() => [...new Set(groups.map(group => group.originalActivity).filter(Boolean))], [groups]);
 const dates = [...new Set(groups.map(group => group.originalDate).filter(validDate))].sort();
 const schools = [...new Set(groups.map(group => group.school.trim()).filter(Boolean))];
 const count = (moment: string) => groups.filter(group => group.moment === moment).reduce((sum, group) => sum + group.ids.filter(id => !rows.find(row => row.id === id)?.reviewExcluded).length, 0);
 const canContinue = Boolean(activity.trim()) && groups.length > 0 && groups.every(group => validDate(group.date) && ["PRE", "POST"].includes(group.moment)) && count("PRE") > 0 && count("POST") > 0 && (isOpenPublic || schools.includes(school));
 function update(key: string, patch: Partial<Group>) { setGroups(current => current.map(group => group.key === key ? { ...group, ...patch } : group)); }
 function apply() {
  const corrections = groups.flatMap(group => group.ids.flatMap(id => {
   const patch: Correction = { id };
   if (activity.trim() !== group.originalActivity) patch.activity = activity.trim();
   if (group.date !== group.originalDate) patch.date = group.date;
   if (group.school.trim() && group.school.trim() !== group.originalSchool) patch.school = group.school.trim();
   if (group.moment !== group.originalMoment && (group.moment === "PRE" || group.moment === "POST")) patch.moment = group.moment;
   return Object.keys(patch).length > 1 ? [patch] : [];
  }));
  onApply(corrections, isOpenPublic ? "" : school);
 }
 return <Modal open={open} width="65rem" title={stage === "edit" ? (en ? "Resolve grouping differences" : "Corregir datos para agrupar") : (en ? "Confirm grouping" : "Confirmar agrupación")} onClose={() => { if (!saving) onClose(); }} footer={<><Button variant="secondary" disabled={saving} onClick={() => stage === "confirm" ? setStage("edit") : onClose()}>{stage === "confirm" ? (en ? "Back" : "Atrás") : (en ? "Cancel" : "Cancelar")}</Button>{stage === "edit" ? <Button disabled={!canContinue} onClick={() => setStage("confirm")}>{en ? "Review grouping" : "Revisar agrupación"}</Button> : <Button loading={saving} onClick={apply}>{en ? "Confirm and group" : "Confirmar y agrupar"}</Button>}</>}>
  {stage === "edit" ? <div className="space-y-4"><p role="alert" className="rounded bg-amber-50 p-3 text-sm text-amber-900">{error}</p><p className="text-sm">{en ? "Choose one activity and review each group. Different dates and schools may be kept. Changes are saved only when you confirm." : "Elige una actividad y revisa cada grupo. Puedes conservar fechas y escuelas diferentes. Los cambios se guardan solo al confirmar."}</p>
   <div className="grid gap-3 md:grid-cols-2"><Dropdown label={en ? "Activity for all responses" : "Actividad para todas las respuestas"} value={customActivity ? "__other__" : activity} options={[{ value: "", label: en ? "Select an activity" : "Selecciona una actividad" }, ...activities.map(value => ({ value, label: value })), { value: "__other__", label: en ? "Other activity" : "Otra actividad" }]} onChange={value => { setCustomActivity(value === "__other__"); setActivity(value === "__other__" ? "" : value); }} />{customActivity && <TextField label={en ? "Other activity" : "Otra actividad"} value={activity} maxLength={200} onChange={event => setActivity(event.target.value)} />}</div>
   {groups.map((group, index) => <div key={group.key} className="space-y-3 rounded border p-3"><p className="text-sm font-semibold">{en ? "Group" : "Grupo"} {index + 1} · {group.ids.length} {en ? "responses" : "respuestas"}</p><p className="text-xs text-gray-500">{en ? "Original" : "Original"}: {group.originalSchool || "—"} · {group.originalDate || "—"} · {group.originalActivity || "—"} · {group.originalMoment}</p><div className="grid gap-3 md:grid-cols-3"><TextField label={en ? "School / group" : "Escuela / grupo"} value={group.school} maxLength={200} onChange={event => update(group.key, { school: event.target.value })}/><div className="space-y-2"><Dropdown label={en ? "Course date" : "Fecha del curso"} value={customDates.includes(group.key) ? "__other__" : validDate(group.date) ? group.date : ""} options={[{ value: "", label: en ? "Select a date" : "Selecciona una fecha" }, ...dates.map(value => ({ value, label: value })), { value: "__other__", label: en ? "Other date" : "Otra fecha" }]} onChange={value => { setCustomDates(current => value === "__other__" ? [...new Set([...current, group.key])] : current.filter(key => key !== group.key)); update(group.key, { date: value === "__other__" ? "" : value }); }}/>{customDates.includes(group.key) && <TextField label={en ? "Other date" : "Otra fecha"} type="date" value={group.date} onChange={event => update(group.key, { date: event.target.value })}/>}</div><Dropdown label={en ? "Moment" : "Momento"} value={group.moment} options={[{ value: "", label: en ? "Select" : "Selecciona" }, { value: "PRE", label: "Pre" }, { value: "POST", label: "Post" }]} onChange={moment => update(group.key, { moment })}/></div></div>)}
   {!isOpenPublic && <Dropdown label={en ? "Main school" : "Escuela principal"} value={school} options={[{ value: "", label: en ? "Select a school" : "Selecciona una escuela" }, ...schools.map(value => ({ value, label: value }))]} onChange={setSchool}/>}<p className="text-sm text-gray-600">{en ? "At least one valid Pre and Post response is required. Errors, duplicates, incompatible instruments and protected courses must be reviewed separately." : "Se necesita al menos una respuesta válida Pre y Post. Los errores de origen, duplicados, instrumentos incompatibles y cursos protegidos deben revisarse por separado."}</p>
  </div> : <div className="space-y-3"><p role="alert" className="rounded bg-amber-50 p-3 text-sm text-amber-900">{error}</p><p>{en ? "Are you sure you want to group these responses with the following information?" : "¿Estás seguro de agrupar estas respuestas con la siguiente información?"}</p><p><strong>{en ? "Activity" : "Actividad"}:</strong> {activity.trim()}</p><p><strong>{en ? "Main school" : "Escuela principal"}:</strong> {isOpenPublic ? (en ? "Open to the public" : "Abierto al público") : school}</p><ul className="space-y-1">{groups.map(group => <li key={group.key}>• {group.school || (en ? "No school" : "Sin escuela")} · {group.date} · {group.moment} · {group.ids.length} {en ? "responses" : "respuestas"}</li>)}</ul><p className="text-sm text-gray-600">{en ? "The corrections and grouping will be saved together." : "Las correcciones y la agrupación se guardarán juntas."}</p></div>}
 </Modal>;
}
