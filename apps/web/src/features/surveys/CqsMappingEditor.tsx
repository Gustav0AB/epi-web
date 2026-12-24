import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { useEffect, useState } from "react";
import type { CqsMapping } from "@epi/shared";
import { Button, Dropdown, Modal } from "@epi/ui";
import { toggleVisibleQuestions } from "./setup-bulk-edit";
import { applyCqsBulkChanges, cqsUsesForTarget } from "./cqs-bulk-edit";
import { jotformDisplayText } from "./jotform-display";

type Question = { externalId: string; text: string; options?: string[]; sourceContext?: { matrixParent?: boolean | undefined; section?: { text: string } | undefined; matrix?: { text: string } | undefined } | null | undefined };
export const emptyCqsMapping = (): CqsMapping => ({ groupQuestion: "", participantTypeQuestion: "", instructors: [{ nameQuestion: "", questionIds: [] }, { nameQuestion: "", questionIds: [] }, { nameQuestion: "", questionIds: [] }], courseQuestions: [], professionalDevelopmentQuestions: [] });

function instructorPlaceholder(question: Question): number | null {
  const text = `${question.text} ${question.sourceContext?.matrix?.text ?? ""}`;
  const found = [...text.matchAll(/\{\s*instructor\s*([123])\s*\}/gi)].map(match => Number(match[1]));
  const unique = [...new Set(found)];
  return unique.length === 1 ? unique[0]! - 1 : null;
}

export function detectCqsInstructors(value: CqsMapping, questions: Question[]): CqsMapping {
  const visible = questions.filter(question => !question.sourceContext?.matrixParent);
  const tagged = visible.flatMap(question => { const slot = instructorPlaceholder(question); return slot === null ? [] : [{ question, slot }]; });
  if (!tagged.length) return value;
  const instructors = Array.from({ length: 3 }, (_, index) => ({ nameQuestion: value.instructors[index]?.nameQuestion ?? "", questionIds: [...(value.instructors[index]?.questionIds ?? [])] }));
  const occupied = new Set([value.groupQuestion, value.activityQuestion, value.participantTypeQuestion, value.participantNameQuestion, ...instructors.map(item => item.nameQuestion), ...instructors.flatMap(item => item.questionIds), ...value.courseQuestions, ...(value.professionalDevelopmentQuestions ?? [])].filter(Boolean));
  const reviewed = new Set(value.autoInstructorReviewedIds ?? []);
  let changed = false;
  for (const slot of [0, 1, 2]) {
    if (instructors[slot]!.nameQuestion || !tagged.some(item => item.slot === slot && !reviewed.has(item.question.externalId) && !occupied.has(item.question.externalId))) continue;
    const matches = visible.filter(question => !occupied.has(question.externalId) && new RegExp(`^instructor\\s*${slot + 1}(?:\\s*(?:name|nombre))?$`, "i").test(jotformDisplayText(question.text).trim()));
    if (matches.length === 1) { instructors[slot]!.nameQuestion = matches[0]!.externalId; occupied.add(matches[0]!.externalId); changed = true; }
  }
  for (const { question, slot } of tagged) {
    if (reviewed.has(question.externalId) || occupied.has(question.externalId) || !instructors[slot]!.nameQuestion) continue;
    instructors[slot]!.questionIds.push(question.externalId); occupied.add(question.externalId); reviewed.add(question.externalId); changed = true;
  }
  return changed ? { ...value, instructors, autoInstructorReviewedIds: [...reviewed] } : value;
}

export function CqsMappingEditor({ value, questions, onChange }: { value: CqsMapping; questions: Question[]; onChange: (next: CqsMapping) => void }) {
  const { t: translateScreen } = useScreenTranslations();
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [bulkTarget, setBulkTarget] = useState("keep");
  const [bulkUse, setBulkUse] = useState("keep");
  const [bulkMessage, setBulkMessage] = useState("");
  const visible = questions.filter(question => !question.sourceContext?.matrixParent);
  const options = [{ value: "", label: translateScreen("i18nPass.selecciona_una_pregunta_24") }, ...visible.map((question, index) => ({ value: question.externalId, label: `${index + 1}. ${question.sourceContext?.matrix?.text || question.sourceContext?.section?.text ? `${jotformDisplayText(question.sourceContext?.matrix?.text || question.sourceContext?.section?.text || "")} · ` : ""}${jotformDisplayText(question.text)}` }))];
  const instructors = Array.from({ length: 3 }, (_, index) => value.instructors[index] ?? { nameQuestion: "", questionIds: [] });
  useEffect(() => { const next = detectCqsInstructors(value, questions); if (next !== value) onChange(next); }, [value, questions, onChange]);
  const clean = (id: string) => ({ reportUses: (value.reportUses ?? []).filter(item => item.questionId !== id), courseQuestions: value.courseQuestions.filter(item => item !== id), professionalDevelopmentQuestions: (value.professionalDevelopmentQuestions ?? []).filter(item => item !== id), instructors: instructors.map(item => ({ ...item, questionIds: item.questionIds.filter(questionId => questionId !== id) })) });
  const setIdentifier = (key: "groupQuestion" | "activityQuestion" | "participantTypeQuestion" | "participantNameQuestion", id: string) => onChange({ ...value, ...clean(id), [key]: id });
  const setInstructor = (slot: number, nameQuestion: string) => {
    const cleaned = clean(nameQuestion);
    const removed = nameQuestion ? [] : cleaned.instructors[slot]?.questionIds ?? [];
    onChange({ ...value, ...cleaned,
      reportUses: cleaned.reportUses.filter(item => !removed.includes(item.questionId)),
      autoInstructorReviewedIds: [...new Set([...(value.autoInstructorReviewedIds ?? []), ...removed])],
      instructors: cleaned.instructors.map((item, index) => index === slot ? { ...item, nameQuestion, questionIds: nameQuestion ? item.questionIds : [] } : item),
    });
  };
  const identifiers = new Set([value.groupQuestion, value.activityQuestion, value.participantTypeQuestion, value.participantNameQuestion, ...instructors.map(item => item.nameQuestion)].filter(Boolean));
  const selectable = visible.filter(question => !identifiers.has(question.externalId));
  const selectableIds = selectable.map(question => question.externalId);
  const selectedVisible = selected.filter(id => selectableIds.includes(id));
  const bulkResult = applyCqsBulkChanges(value, selectedVisible, bulkTarget, bulkUse);
  const changeBlock = (id: string, target: string) => onChange({ ...value,
    autoInstructorReviewedIds: [...new Set([...(value.autoInstructorReviewedIds ?? []), ...(visible.some(question => question.externalId === id && instructorPlaceholder(question) !== null) ? [id] : [])])],
    reportUses: (value.reportUses ?? []).filter(item => item.questionId !== id),
    courseQuestions: target === "course" ? [...value.courseQuestions.filter(item => item !== id), id] : value.courseQuestions.filter(item => item !== id),
    professionalDevelopmentQuestions: target === "professional" ? [...(value.professionalDevelopmentQuestions ?? []).filter(item => item !== id), id] : (value.professionalDevelopmentQuestions ?? []).filter(item => item !== id),
    instructors: instructors.map((item, index) => ({ ...item, questionIds: target === `instructor${index}` ? [...item.questionIds.filter(questionId => questionId !== id), id] : item.questionIds.filter(questionId => questionId !== id) })),
  });
  const useOptions = (target: string) => target === "course" ? [{ value: "overall_satisfaction", label: translateScreen("i18nPass.satisfaccion_general_25") }, { value: "activity_satisfaction", label: translateScreen("i18nPass.satisfaccion_por_actividad_26") }, { value: "recommendation", label: translateScreen("i18nPass.recomendacion_27") }, { value: "testimonial", label: translateScreen("i18nPass.testimonio_28") }] : target === "professional" ? [{ value: "professional_development", label: translateScreen("i18nPass.desarrollo_profesional_29") }] : target.startsWith("instructor") ? [{ value: "instructor_satisfaction", label: translateScreen("i18nPass.satisfaccion_del_instructor_30") }] : [];
  return <section className="space-y-4"><h2 className="font-semibold">{translateScreen("interface.long26")}</h2><p className="text-sm">{translateScreen("cqs.guide")}</p>
    <div className="grid gap-3 md:grid-cols-2"><Dropdown label={translateScreen("i18nPass.grupo_o_curso_31")} value={value.groupQuestion} options={options} onChange={groupQuestion => setIdentifier("groupQuestion", groupQuestion)} /><Dropdown label={translateScreen("cqs.activityIdentifier")} value={value.activityQuestion ?? ""} options={options} onChange={id => setIdentifier("activityQuestion", id)} /><Dropdown label={translateScreen("i18nPass.tipo_de_participante_opcional_32")} value={value.participantTypeQuestion} options={options} onChange={id => setIdentifier("participantTypeQuestion", id)} /><Dropdown label={translateScreen("i18nPass.nombre_del_participante_para_la_cita_33")} value={value.participantNameQuestion ?? ""} options={options} onChange={id => setIdentifier("participantNameQuestion", id)} />{instructors.map((item, index) => <Dropdown key={index} label={`${translateScreen("i18nPass.instructorIdentifier")} ${index + 1}`} value={item.nameQuestion} options={options} onChange={nameQuestion => setInstructor(index, nameQuestion)} />)}</div>
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded border bg-white p-3 shadow-sm"><span>{selectedVisible.length} {translateScreen("i18nPass.selectedQuestions")}</span><Button size="sm" variant="secondary" disabled={!selectableIds.length} onClick={() => setSelected(current => toggleVisibleQuestions(current, selectableIds))}>{selectableIds.length > 0 && selectableIds.every(id => selectedVisible.includes(id)) ? translateScreen("i18nPass.deseleccionar_visibles_34") : translateScreen("i18nPass.seleccionar_todas_las_visibles_35")}</Button><Button size="sm" variant="secondary" disabled={!selectedVisible.length} onClick={() => { setBulkTarget("keep"); setBulkUse("keep"); setBulkOpen(true); }}>{translateScreen("i18nPass.editar_seleccionadas_36")}</Button><Button size="sm" variant="ghost" disabled={!selectedVisible.length} onClick={() => setSelected([])}>{translateScreen("i18nPass.limpiar_seleccion_37")}</Button></div>
    {bulkMessage && <p role="status" className="text-sm">{bulkMessage}</p>}
    <div className="space-y-2">{selectable.map(question => {
      const selected = value.courseQuestions.includes(question.externalId) ? "course" : value.professionalDevelopmentQuestions?.includes(question.externalId) ? "professional" : instructors.findIndex(item => item.questionIds.includes(question.externalId));
      const target = typeof selected === "number" && selected >= 0 ? `instructor${selected}` : selected === "course" || selected === "professional" ? selected : "";
      const selectedUse = (value.reportUses ?? []).find(item => item.questionId === question.externalId)?.use ?? "";
      return <div key={question.externalId} className="grid items-center gap-2 rounded border p-3 md:grid-cols-[auto_minmax(0,1fr)_15rem_15rem]"><input type="checkbox" aria-label={`${translateScreen("i18nPass.seleccionar_6")} ${jotformDisplayText(question.text)}`} checked={selectedVisible.includes(question.externalId)} onChange={event => setSelected(current => event.target.checked ? [...new Set([...current, question.externalId])] : current.filter(id => id !== question.externalId))} /><span className="break-words">{(question.sourceContext?.matrix?.text || question.sourceContext?.section?.text) && <span className="block text-xs text-gray-500">{jotformDisplayText(question.sourceContext?.matrix?.text || question.sourceContext?.section?.text || "")}</span>}{jotformDisplayText(question.text)}</span><Dropdown id={`cqs-${question.externalId}`} label={translateScreen("i18nPass.asignacion_38")} value={target} options={[{ value: "", label: translateScreen("i18nPass.no_incluir_39") }, { value: "course", label: translateScreen("i18nPass.evaluacion_del_curso_40") }, { value: "instructor0", label: translateScreen("i18nPass.evaluacion_del_instructor_1_41") }, { value: "instructor1", label: translateScreen("i18nPass.evaluacion_del_instructor_2_42") }, { value: "instructor2", label: translateScreen("i18nPass.evaluacion_del_instructor_3_43") }, { value: "professional", label: translateScreen("i18nPass.professional_development_44") }]} onChange={target => changeBlock(question.externalId, target)} /><Dropdown id={`cqs-report-${question.externalId}`} label={translateScreen("i18nPass.usar_en_el_reporte_como_45")} disabled={!target} value={selectedUse} options={[{ value: "", label: translateScreen("i18nPass.sin_asignar_al_reporte_46") }, ...useOptions(target)]} onChange={use => onChange({ ...value, reportUses: [...(value.reportUses ?? []).filter(item => item.questionId !== question.externalId), ...(use ? [{ questionId: question.externalId, use: use as NonNullable<CqsMapping["reportUses"]>[number]["use"] }] : [])] })} />{["activity_satisfaction", "recommendation"].includes(selectedUse) && <div className="space-y-2 rounded bg-slate-50 p-3 md:col-span-4"><p className="text-sm font-semibold">{translateScreen("cqs.responseRule")}</p><p className="text-sm">{translateScreen("cqs.responseRuleHelp")}</p>{!(question.options?.length) && <p role="alert">{translateScreen("cqs.noResponseOptions")}</p>}{(question.options ?? []).map(option => { const config = value.reportUses?.find(item => item.questionId === question.externalId); const selected = config?.favorableOptions?.includes(option) ? "favorable" : config?.excludedOptions?.includes(option) ? "excluded" : "unfavorable"; return <label key={option} className="grid items-center gap-2 sm:grid-cols-[1fr_12rem]"><span>{jotformDisplayText(option)}</span><select className="rounded border border-gray-300 bg-white p-2" value={selected} onChange={event => { const classification = event.target.value; onChange({ ...value, reportUses: (value.reportUses ?? []).map(item => item.questionId !== question.externalId ? item : { ...item, favorableOptions: [...(item.favorableOptions ?? []).filter(entry => entry !== option), ...(classification === "favorable" ? [option] : [])], excludedOptions: [...(item.excludedOptions ?? []).filter(entry => entry !== option), ...(classification === "excluded" ? [option] : [])] }) }); }}><option value="unfavorable">{translateScreen("cqs.responseUnfavorable")}</option><option value="favorable">{translateScreen("cqs.responseFavorable")}</option><option value="excluded">{translateScreen("cqs.responseExcluded")}</option></select></label>; })}</div>}</div>;
    })}</div>
    <Modal open={bulkOpen} title={translateScreen("i18nPass.editar_preguntas_seleccionadas_47")} onClose={() => setBulkOpen(false)} footer={<><Button variant="secondary" onClick={() => setBulkOpen(false)}>{translateScreen("i18nPass.cancelar_3")}</Button><Button disabled={(bulkTarget === "keep" && bulkUse === "keep") || !bulkResult.changed.length} onClick={() => setConfirmOpen(true)}>{translateScreen("i18nPass.revisar_cambios_48")}</Button></>}>
      <div className="space-y-3"><Dropdown label={translateScreen("i18nPass.asignacion_38")} value={bulkTarget} options={[{value:"keep",label:translateScreen("i18nPass.conservar_asignacion_49")},{value:"none",label:translateScreen("i18nPass.no_incluir_39")},{value:"course",label:translateScreen("i18nPass.evaluacion_del_curso_40")},{value:"instructor0",label:translateScreen("i18nPass.evaluacion_del_instructor_1_41")},{value:"instructor1",label:translateScreen("i18nPass.evaluacion_del_instructor_2_42")},{value:"instructor2",label:translateScreen("i18nPass.evaluacion_del_instructor_3_43")},{value:"professional",label:translateScreen("i18nPass.professional_development_44")}]} onChange={setBulkTarget} /><Dropdown label={translateScreen("i18nPass.usar_en_el_reporte_como_45")} value={bulkUse} options={[{value:"keep",label:translateScreen("i18nPass.conservar_uso_compatible_50")},{value:"none",label:translateScreen("i18nPass.sin_asignar_al_reporte_46")},...cqsUsesForTarget("all").map(item => ({ ...item, label: useOptions(item.value === "professional_development" ? "professional" : item.value === "instructor_satisfaction" ? "instructor0" : "course").find(option => option.value === item.value)?.label ?? item.label }))]} onChange={setBulkUse} /></div>
      <p className="mt-3 text-sm">{bulkResult.changed.length} {translateScreen("cqs.compatible")} · {bulkResult.skipped.length} {translateScreen("cqs.unchanged")}.</p>{bulkResult.skipped.length > 0 && <ul className="mt-2 list-disc pl-5 text-sm">{bulkResult.skipped.map(item => <li key={item.id}>{jotformDisplayText(selectable.find(question => question.externalId === item.id)?.text ?? item.id)}: {({ "Es un identificador": translateScreen("cqs.reasonIdentifier"), "Falta identificar al instructor": translateScreen("cqs.reasonInstructor"), "El uso del reporte no corresponde a la asignación": translateScreen("cqs.reasonRole"), "Este uso solo admite una pregunta": translateScreen("cqs.reasonUnique") } as Record<string, string>)[item.reason] ?? item.reason}</li>)}</ul>}<ul className="mt-3 max-h-48 list-disc overflow-y-auto pl-5 text-sm">{selectable.filter(question => selectedVisible.includes(question.externalId)).map(question => <li key={question.externalId}>{jotformDisplayText(question.text)}</li>)}</ul>
    </Modal>
    <Modal open={confirmOpen} title={translateScreen("i18nPass.confirmar_cambios_masivos_51")} onClose={() => setConfirmOpen(false)} footer={<><Button variant="secondary" onClick={() => setConfirmOpen(false)}>{translateScreen("i18nPass.volver_52")}</Button><Button onClick={() => { onChange(bulkResult.mapping); setBulkMessage(translateScreen("cqs.bulkSaved").replace("{changed}", String(bulkResult.changed.length)).replace("{skipped}", String(bulkResult.skipped.length))); setSelected([]); setConfirmOpen(false); setBulkOpen(false); }}>{translateScreen("i18nPass.confirmar_cambios_53")}</Button></>}><p>{translateScreen("cqs.questionsWillChange").replace("{count}", String(bulkResult.changed.length))}</p></Modal>
  </section>;
}
