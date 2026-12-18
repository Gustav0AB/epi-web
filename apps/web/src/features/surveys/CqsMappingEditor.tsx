import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { useEffect, useState } from "react";
import type { CqsMapping } from "@epi/shared";
import { Button, Dropdown, Modal } from "@epi/ui";
import { toggleVisibleQuestions } from "./setup-bulk-edit";
import { applyCqsBulkChanges, cqsUsesForTarget } from "./cqs-bulk-edit";
import { jotformDisplayText } from "./jotform-display";

type Question = { externalId: string; text: string; sourceContext?: { matrixParent?: boolean | undefined; section?: { text: string } | undefined; matrix?: { text: string } | undefined } | null | undefined };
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
  const occupied = new Set([value.groupQuestion, value.participantTypeQuestion, value.participantNameQuestion, ...instructors.map(item => item.nameQuestion), ...instructors.flatMap(item => item.questionIds), ...value.courseQuestions, ...(value.professionalDevelopmentQuestions ?? [])].filter(Boolean));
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
  const options = [{ value: "", label: "Selecciona una pregunta" }, ...visible.map((question, index) => ({ value: question.externalId, label: `${index + 1}. ${question.sourceContext?.matrix?.text || question.sourceContext?.section?.text ? `${jotformDisplayText(question.sourceContext?.matrix?.text || question.sourceContext?.section?.text || "")} · ` : ""}${jotformDisplayText(question.text)}` }))];
  const instructors = Array.from({ length: 3 }, (_, index) => value.instructors[index] ?? { nameQuestion: "", questionIds: [] });
  useEffect(() => { const next = detectCqsInstructors(value, questions); if (next !== value) onChange(next); }, [value, questions, onChange]);
  const clean = (id: string) => ({ reportUses: (value.reportUses ?? []).filter(item => item.questionId !== id), courseQuestions: value.courseQuestions.filter(item => item !== id), professionalDevelopmentQuestions: (value.professionalDevelopmentQuestions ?? []).filter(item => item !== id), instructors: instructors.map(item => ({ ...item, questionIds: item.questionIds.filter(questionId => questionId !== id) })) });
  const setIdentifier = (key: "groupQuestion" | "participantTypeQuestion" | "participantNameQuestion", id: string) => onChange({ ...value, ...clean(id), [key]: id });
  const setInstructor = (slot: number, nameQuestion: string) => {
    const cleaned = clean(nameQuestion);
    const removed = nameQuestion ? [] : cleaned.instructors[slot]?.questionIds ?? [];
    onChange({ ...value, ...cleaned,
      reportUses: cleaned.reportUses.filter(item => !removed.includes(item.questionId)),
      autoInstructorReviewedIds: [...new Set([...(value.autoInstructorReviewedIds ?? []), ...removed])],
      instructors: cleaned.instructors.map((item, index) => index === slot ? { ...item, nameQuestion, questionIds: nameQuestion ? item.questionIds : [] } : item),
    });
  };
  const identifiers = new Set([value.groupQuestion, value.participantTypeQuestion, value.participantNameQuestion, ...instructors.map(item => item.nameQuestion)].filter(Boolean));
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
  const useOptions = (target: string) => target === "course" ? [{ value: "overall_satisfaction", label: "Satisfacción general" }, { value: "activity_satisfaction", label: "Satisfacción por actividad" }, { value: "recommendation", label: "Recomendación" }, { value: "testimonial", label: "Testimonio" }] : target === "professional" ? [{ value: "professional_development", label: "Desarrollo profesional" }] : target.startsWith("instructor") ? [{ value: "instructor_satisfaction", label: "Satisfacción del instructor" }] : [];
  return <section className="space-y-4"><h2 className="font-semibold">{translateScreen("interface.long26")}</h2><p className="text-sm">Selecciona los campos del formulario y asigna cada pregunta a evaluación del curso, evaluación de un instructor o Professional Development. Las preguntas sin asignar no se incluyen en los resultados. Los campos de instructor son opcionales. Las preguntas con {"{instructor1}"}, {"{instructor2}"} o {"{instructor3}"} se asignan si su identificador está disponible. El uso en el reporte es opcional. Los resultados propuestos se muestran para revisión y no se publican automáticamente.</p>
    <div className="grid gap-3 md:grid-cols-2"><Dropdown label="Grupo o curso *" value={value.groupQuestion} options={options} onChange={groupQuestion => setIdentifier("groupQuestion", groupQuestion)} /><Dropdown label="Tipo de participante (opcional)" value={value.participantTypeQuestion} options={options} onChange={id => setIdentifier("participantTypeQuestion", id)} /><Dropdown label="Nombre del participante (para la cita)" value={value.participantNameQuestion ?? ""} options={options} onChange={id => setIdentifier("participantNameQuestion", id)} />{instructors.map((item, index) => <Dropdown key={index} label={`Identificación del instructor ${index + 1}`} value={item.nameQuestion} options={options} onChange={nameQuestion => setInstructor(index, nameQuestion)} />)}</div>
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded border bg-white p-3 shadow-sm"><span>{selectedVisible.length} preguntas seleccionadas</span><Button size="sm" variant="secondary" disabled={!selectableIds.length} onClick={() => setSelected(current => toggleVisibleQuestions(current, selectableIds))}>{selectableIds.length > 0 && selectableIds.every(id => selectedVisible.includes(id)) ? "Deseleccionar visibles" : "Seleccionar todas las visibles"}</Button><Button size="sm" variant="secondary" disabled={!selectedVisible.length} onClick={() => { setBulkTarget("keep"); setBulkUse("keep"); setBulkOpen(true); }}>Editar seleccionadas</Button><Button size="sm" variant="ghost" disabled={!selectedVisible.length} onClick={() => setSelected([])}>Limpiar selección</Button></div>
    {bulkMessage && <p role="status" className="text-sm">{bulkMessage}</p>}
    <div className="space-y-2">{selectable.map(question => {
      const selected = value.courseQuestions.includes(question.externalId) ? "course" : value.professionalDevelopmentQuestions?.includes(question.externalId) ? "professional" : instructors.findIndex(item => item.questionIds.includes(question.externalId));
      const target = typeof selected === "number" && selected >= 0 ? `instructor${selected}` : selected === "course" || selected === "professional" ? selected : "";
      const selectedUse = (value.reportUses ?? []).find(item => item.questionId === question.externalId)?.use ?? "";
      return <div key={question.externalId} className="grid items-center gap-2 rounded border p-3 md:grid-cols-[auto_minmax(0,1fr)_15rem_15rem]"><input type="checkbox" aria-label={`Seleccionar ${jotformDisplayText(question.text)}`} checked={selectedVisible.includes(question.externalId)} onChange={event => setSelected(current => event.target.checked ? [...new Set([...current, question.externalId])] : current.filter(id => id !== question.externalId))} /><span className="break-words">{(question.sourceContext?.matrix?.text || question.sourceContext?.section?.text) && <span className="block text-xs text-gray-500">{jotformDisplayText(question.sourceContext?.matrix?.text || question.sourceContext?.section?.text || "")}</span>}{jotformDisplayText(question.text)}</span><Dropdown id={`cqs-${question.externalId}`} label="Asignación" value={target} options={[{ value: "", label: "No incluir" }, { value: "course", label: "Evaluación del curso" }, { value: "instructor0", label: "Evaluación del instructor 1" }, { value: "instructor1", label: "Evaluación del instructor 2" }, { value: "instructor2", label: "Evaluación del instructor 3" }, { value: "professional", label: "Professional Development" }]} onChange={target => changeBlock(question.externalId, target)} /><Dropdown id={`cqs-report-${question.externalId}`} label="Usar en el reporte como" disabled={!target} value={selectedUse} options={[{ value: "", label: "Sin asignar al reporte" }, ...useOptions(target)]} onChange={use => onChange({ ...value, reportUses: [...(value.reportUses ?? []).filter(item => item.questionId !== question.externalId), ...(use ? [{ questionId: question.externalId, use: use as NonNullable<CqsMapping["reportUses"]>[number]["use"] }] : [])] })} /></div>;
    })}</div>
    <Modal open={bulkOpen} title="Editar preguntas seleccionadas" onClose={() => setBulkOpen(false)} footer={<><Button variant="secondary" onClick={() => setBulkOpen(false)}>Cancelar</Button><Button disabled={(bulkTarget === "keep" && bulkUse === "keep") || !bulkResult.changed.length} onClick={() => setConfirmOpen(true)}>Revisar cambios</Button></>}>
      <div className="space-y-3"><Dropdown label="Asignación" value={bulkTarget} options={[{value:"keep",label:"Conservar asignación"},{value:"none",label:"No incluir"},{value:"course",label:"Evaluación del curso"},{value:"instructor0",label:"Evaluación del instructor 1"},{value:"instructor1",label:"Evaluación del instructor 2"},{value:"instructor2",label:"Evaluación del instructor 3"},{value:"professional",label:"Professional Development"}]} onChange={setBulkTarget} /><Dropdown label="Usar en el reporte como" value={bulkUse} options={[{value:"keep",label:"Conservar uso compatible"},{value:"none",label:"Sin asignar al reporte"},...cqsUsesForTarget("all")]} onChange={setBulkUse} /></div>
      <p className="mt-3 text-sm">{bulkResult.changed.length} compatibles · {bulkResult.skipped.length} sin cambios.</p>{bulkResult.skipped.length > 0 && <ul className="mt-2 list-disc pl-5 text-sm">{bulkResult.skipped.map(item => <li key={item.id}>{jotformDisplayText(selectable.find(question => question.externalId === item.id)?.text ?? item.id)}: {item.reason}</li>)}</ul>}<ul className="mt-3 max-h-48 list-disc overflow-y-auto pl-5 text-sm">{selectable.filter(question => selectedVisible.includes(question.externalId)).map(question => <li key={question.externalId}>{jotformDisplayText(question.text)}</li>)}</ul>
    </Modal>
    <Modal open={confirmOpen} title="Confirmar cambios masivos" onClose={() => setConfirmOpen(false)} footer={<><Button variant="secondary" onClick={() => setConfirmOpen(false)}>Volver</Button><Button onClick={() => { onChange(bulkResult.mapping); setBulkMessage(`Se actualizaron ${bulkResult.changed.length} preguntas; ${bulkResult.skipped.length} quedaron sin cambios. Guarda el borrador para conservar los cambios.`); setSelected([]); setConfirmOpen(false); setBulkOpen(false); }}>Confirmar cambios</Button></>}><p>Se modificarán {bulkResult.changed.length} preguntas. Las incompatibles no cambiarán. Los cambios se guardan al guardar el borrador.</p></Modal>
  </section>;
}
