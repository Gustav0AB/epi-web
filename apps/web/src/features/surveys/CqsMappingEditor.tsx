import type { CqsMapping } from "@epi/shared";
import { Dropdown } from "@epi/ui";
import { jotformDisplayText } from "./jotform-display";

type Question = { externalId: string; text: string; sourceContext?: { matrixParent?: boolean | undefined; section?: { text: string } | undefined; matrix?: { text: string } | undefined } | null | undefined };
export const emptyCqsMapping = (): CqsMapping => ({ groupQuestion: "", participantTypeQuestion: "", instructors: [{ nameQuestion: "", questionIds: [] }, { nameQuestion: "", questionIds: [] }], courseQuestions: [] });

export function CqsMappingEditor({ value, questions, onChange }: { value: CqsMapping; questions: Question[]; onChange: (next: CqsMapping) => void }) {
  const visible = questions.filter(question => !question.sourceContext?.matrixParent);
  const options = [{ value: "", label: "Selecciona una pregunta" }, ...visible.map((question, index) => ({ value: question.externalId, label: `${index + 1}. ${question.sourceContext?.matrix?.text || question.sourceContext?.section?.text ? `${jotformDisplayText(question.sourceContext?.matrix?.text || question.sourceContext?.section?.text || "")} · ` : ""}${jotformDisplayText(question.text)}` }))];
  const instructors = [value.instructors[0] ?? { nameQuestion: "", questionIds: [] }, value.instructors[1] ?? { nameQuestion: "", questionIds: [] }];
  const clean = (id: string) => ({ courseQuestions: value.courseQuestions.filter(item => item !== id), instructors: instructors.map(item => ({ ...item, questionIds: item.questionIds.filter(questionId => questionId !== id) })) });
  const setIdentifier = (key: "groupQuestion" | "participantTypeQuestion", id: string) => onChange({ ...value, ...clean(id), [key]: id });
  const setInstructor = (slot: number, nameQuestion: string) => { const cleaned = clean(nameQuestion); onChange({ ...value, ...cleaned, instructors: cleaned.instructors.map((item, index) => index === slot ? { ...item, nameQuestion } : item) }); };
  const identifiers = new Set([value.groupQuestion, value.participantTypeQuestion, ...instructors.map(item => item.nameQuestion)].filter(Boolean));
  const changeBlock = (id: string, target: string) => onChange({ ...value,
    courseQuestions: target === "course" ? [...value.courseQuestions.filter(item => item !== id), id] : value.courseQuestions.filter(item => item !== id),
    instructors: instructors.map((item, index) => ({ ...item, questionIds: target === `instructor${index}` ? [...item.questionIds.filter(questionId => questionId !== id), id] : item.questionIds.filter(questionId => questionId !== id) })),
  });
  return <section className="space-y-4"><h2 className="font-semibold">Identificadores y preguntas de calidad</h2><p className="text-sm">Selecciona los campos del formulario y asigna cada pregunta a curso o a un instructor. Las preguntas sin asignar no se incluyen en los resultados.</p>
    <div className="grid gap-3 md:grid-cols-2"><Dropdown label="Grupo o curso *" value={value.groupQuestion} options={options} onChange={groupQuestion => setIdentifier("groupQuestion", groupQuestion)} /><Dropdown label="Tipo de participante *" value={value.participantTypeQuestion} options={options} onChange={participantTypeQuestion => setIdentifier("participantTypeQuestion", participantTypeQuestion)} />{instructors.map((item, index) => <Dropdown key={index} label={`Instructor ${index + 1}${index === 0 ? " *" : " (opcional)"}`} value={item.nameQuestion} options={options} onChange={nameQuestion => setInstructor(index, nameQuestion)} />)}</div>
    <div className="space-y-2">{visible.filter(question => !identifiers.has(question.externalId)).map(question => {
      const selected = value.courseQuestions.includes(question.externalId) ? "course" : instructors.findIndex(item => item.questionIds.includes(question.externalId));
      return <div key={question.externalId} className="grid items-center gap-2 rounded border p-3 md:grid-cols-[minmax(0,1fr)_15rem]"><span className="break-words">{(question.sourceContext?.matrix?.text || question.sourceContext?.section?.text) && <span className="block text-xs text-gray-500">{jotformDisplayText(question.sourceContext?.matrix?.text || question.sourceContext?.section?.text || "")}</span>}{jotformDisplayText(question.text)}</span><Dropdown id={`cqs-${question.externalId}`} label="Asignación" value={typeof selected === "number" && selected >= 0 ? `instructor${selected}` : selected === "course" ? "course" : ""} options={[{ value: "", label: "No incluir" }, { value: "course", label: "Curso general" }, { value: "instructor0", label: "Instructor 1" }, { value: "instructor1", label: "Instructor 2" }]} onChange={target => changeBlock(question.externalId, target)} /></div>;
    })}</div>
  </section>;
}
