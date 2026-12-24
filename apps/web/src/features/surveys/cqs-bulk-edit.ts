import type { CqsMapping } from "@epi/shared";

type Use = NonNullable<CqsMapping["reportUses"]>[number]["use"];
const uses: { value: Use; label: string; targets: string[] }[] = [
  { value: "overall_satisfaction", label: "Satisfacción general", targets: ["course"] },
  { value: "activity_satisfaction", label: "Satisfacción por actividad", targets: ["course"] },
  { value: "recommendation", label: "Recomendación", targets: ["course"] },
  { value: "testimonial", label: "Testimonio", targets: ["course"] },
  { value: "instructor_satisfaction", label: "Satisfacción del instructor", targets: ["instructor0", "instructor1", "instructor2"] },
  { value: "professional_development", label: "Desarrollo profesional", targets: ["professional"] },
];
export function cqsUsesForTarget(target: string) {
  return uses.filter(item => target === "all" || item.targets.includes(target)).map(({ value, label }) => ({ value, label }));
}
export function applyCqsBulkChanges(value: CqsMapping, ids: string[], target: string, reportUse: string) {
  let mapping: CqsMapping = { ...value, instructors: value.instructors.map(item => ({ ...item, questionIds: [...item.questionIds] })), courseQuestions: [...value.courseQuestions], professionalDevelopmentQuestions: [...(value.professionalDevelopmentQuestions ?? [])], reportUses: [...(value.reportUses ?? [])] };
  const changed: string[] = [];
  const skipped: { id: string; reason: string }[] = [];
  const identifiers = new Set([value.groupQuestion, value.activityQuestion, value.participantTypeQuestion, value.participantNameQuestion, ...value.instructors.map(item => item.nameQuestion)].filter(Boolean));
  for (const id of [...new Set(ids)]) {
    if (identifiers.has(id)) { skipped.push({ id, reason: "Es un identificador" }); continue; }
    const instructorIndex = mapping.instructors.findIndex(item => item.questionIds.includes(id));
    const current = mapping.courseQuestions.includes(id) ? "course" : mapping.professionalDevelopmentQuestions?.includes(id) ? "professional" : instructorIndex >= 0 ? `instructor${instructorIndex}` : "none";
    const next = target === "keep" ? current : target;
    const instructor = /^instructor([012])$/.exec(next);
    if (instructor && !mapping.instructors[Number(instructor[1])]?.nameQuestion) { skipped.push({ id, reason: "Falta identificar al instructor" }); continue; }
    const previousUse = mapping.reportUses?.find(item => item.questionId === id)?.use;
    const nextUse = reportUse === "keep" ? previousUse : reportUse === "none" ? undefined : reportUse as Use;
    const compatible = nextUse && uses.some(item => item.value === nextUse && item.targets.includes(next));
    if (reportUse !== "keep" && nextUse && !compatible) { skipped.push({ id, reason: "El uso del reporte no corresponde a la asignación" }); continue; }
    if (nextUse && compatible && ["overall_satisfaction", "recommendation"].includes(nextUse) && mapping.reportUses?.some(item => item.questionId !== id && item.use === nextUse)) { skipped.push({ id, reason: "Este uso solo admite una pregunta" }); continue; }
    mapping = { ...mapping,
      courseQuestions: [...mapping.courseQuestions.filter(item => item !== id), ...(next === "course" ? [id] : [])],
      professionalDevelopmentQuestions: [...(mapping.professionalDevelopmentQuestions ?? []).filter(item => item !== id), ...(next === "professional" ? [id] : [])],
      instructors: mapping.instructors.map((item, index) => ({ ...item, questionIds: [...item.questionIds.filter(questionId => questionId !== id), ...(next === `instructor${index}` ? [id] : [])] })),
      reportUses: [...(mapping.reportUses ?? []).filter(item => item.questionId !== id), ...(nextUse && compatible ? [mapping.reportUses?.find(item => item.questionId === id && item.use === nextUse) ?? { questionId: id, use: nextUse }] : [])],
      autoInstructorReviewedIds: [...new Set([...(mapping.autoInstructorReviewedIds ?? []), id])],
    };
    changed.push(id);
  }
  return { mapping, changed, skipped };
}

/** Bulk option rules are available only when every selected activity has identical options. */
export function cqsBulkActivityOptions(mapping: CqsMapping, questions: { externalId: string; options?: string[] | undefined }[]): string[] | null {
  if (!questions.length) return null;
  const first = questions[0]?.options ?? [];
  if (!first.length || new Set(first).size !== first.length) return null;
  const expected = JSON.stringify([...first].sort());
  if (questions.some(question => !mapping.reportUses?.some(item => item.questionId === question.externalId && item.use === "activity_satisfaction") || !question.options || new Set(question.options).size !== question.options.length || JSON.stringify([...question.options].sort()) !== expected)) return null;
  return first;
}
export function applyCqsBulkActivityRules(mapping: CqsMapping, questions: { externalId: string; options?: string[] | undefined }[], favorableOptions: string[], excludedOptions: string[]): CqsMapping | null {
  const options = cqsBulkActivityOptions(mapping, questions);
  if (!options || !favorableOptions.length || new Set(favorableOptions).size !== favorableOptions.length || new Set(excludedOptions).size !== excludedOptions.length || favorableOptions.some(option => excludedOptions.includes(option)) || [...favorableOptions, ...excludedOptions].some(option => !options.includes(option))) return null;
  const ids = new Set(questions.map(question => question.externalId));
  return { ...mapping, reportUses: (mapping.reportUses ?? []).map(item => ids.has(item.questionId) ? { ...item, favorableOptions: [...favorableOptions], excludedOptions: [...excludedOptions] } : item) };
}
