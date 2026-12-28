import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { formatDisplayNumber } from "../../shared/format-number";
import { jotformDisplayText } from "./jotform-display";
import { useEffect, useState } from "react";
import { scoringQuestionPage } from "./setup-steps";
import { assistantScoringReady, correctAnswerValues, scaleOptionPoints, setAssistantScoring, questionClassification, activeAnalysisWeights, setAnalysisWeights, type AnalysisWeights, ANALYSIS_TYPES, configuredForAnalysis, type AnalysisType, type SurveySetupQuestion } from "@epi/shared";
import { Button, Dropdown, Modal, Pagination, Table, TextField } from "@epi/ui";

import type { AnalysisReuseScope } from "./setup-analysis-reuse";
import { ScoringProposal } from "./ScoringProposal";
import { ReuseAnalysisScoring } from "./ReuseAnalysisScoring";

import { SetupWeightsTable, weightedMaximum } from "./SetupWeightsTable";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";

type Question = SurveySetupQuestion & { options: string[] };
const labels = { pre_post: "Pre/Post", pre_post_post: "Pre/Post + Post-post" };
export function invertAllCompatibleScales(questions: Question[], analysisType: AnalysisType): Question[] {
  return questions.map(question => {
    const rule = question.analysisScoring?.find(item => item.analysisType === analysisType);
    if (rule?.scoringMode !== "ordered_scale" || rule.inverse || !configuredForAnalysis(question, analysisType) || !assistantScoringReady([question], analysisType)) return question;
    return { ...question, analysisScoring: question.analysisScoring!.map(item => item === rule ? { ...item, inverse: true } : item) };
  });
}

export function analysisScoringText(question: SurveySetupQuestion) {
  return question.analysisScoring?.map(rule => `${labels[rule.analysisType]}: máximo ${rule.maxScore ?? "pendiente"}${rule.scoringMode === "ordered_scale" ? `; escala ${rule.inverse ? "inversa" : "normal"}: ${scaleOptionPoints(rule.scaleOptions ?? [], rule.maxScore, rule.inverse, rule.excludedOptions).map(item => `${item.value} = ${rule.excludedOptions?.includes(item.value) ? "no puntuable" : item.score === null ? "pendiente" : formatDisplayNumber(item.score)}`).join(", ")}` : rule.scoringMode === "numeric_range" ? `; rango ${rule.numericRange?.minimum ?? "pendiente"} a ${rule.numericRange?.maximum ?? "pendiente"}; dirección ${rule.numericRange?.direction === "direct" ? "directa" : rule.numericRange?.direction === "reverse" ? "inversa" : "pendiente"}` : rule.scoringMode === "option_scores" ? `; puntos por opción: ${rule.optionScores?.map(item => `${item.value} = ${item.excluded ? "no puntuable" : item.score ?? "pendiente"}`).join(", ") || "pendiente"}` : correctAnswerValues(rule).length ? `; correctas: ${correctAnswerValues(rule).join(", ")}` : ""}${rule.responsePolicy ? `; blancos: ${rule.responsePolicy.blank === "exclude" ? "excluir" : "pendiente"}; inválidos: ${rule.responsePolicy.invalid === "review" ? "revisar" : "pendiente"}` : ""}${rule.scoringMode !== "ordered_scale" && rule.excludedOptions?.length ? `; no puntuables: ${rule.excludedOptions.join(", ")}` : ""}${configuredForAnalysis(question, rule.analysisType) ? "" : " (inactiva)"}`).join(" | ") || "Sin puntuación por análisis";
}

export function AnalysisAnswerScoring({ question, questions, analysisType, onChange, showErrors = true }: { showErrors?: boolean; question: Question; questions: Question[]; analysisType: AnalysisType; onChange: (questions: SurveySetupQuestion[]) => void }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const rule = question.analysisScoring?.find(item => item.analysisType === analysisType);
  const mode = rule?.scoringMode === "ordered_scale" ? "ordered_scale" : question.type === "ONE_ANSWER" ? "standard" : "ordered_scale";
  const compatible = !rule || assistantScoringReady([question], analysisType);
  const correct = correctAnswerValues(rule);
  return <div className="w-56 space-y-2">
    {rule && !compatible && <p role="alert" className="text-sm text-amber-700">{translateScreen("interface.long17")}</p>}
    {question.type === "ONE_ANSWER" && <Dropdown aria-label={`Método de puntuación ${labels[analysisType]}: ${question.text}`} value={mode} options={[{ value: "standard", label: translateScreen("surveySetup.weightAnswer") }, { value: "ordered_scale", label: sgeTranslate("languageAudit.173") }]} onChange={scoringMode => onChange(setAssistantScoring(questions, question.externalId, analysisType, { scoringMode }))} />}
    {mode === "standard" ? <>
      {question.options.length ? <fieldset aria-label={`Respuestas correctas ${labels[analysisType]}: ${question.text}`} aria-invalid={showErrors && !correct.length || undefined} className="space-y-1"><legend className="text-sm font-medium">{translateScreen("assistant.extra13")}</legend>{question.options.map(value => <label key={value} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={correct.includes(value)} disabled={rule?.excludedOptions?.includes(value)} onChange={event => onChange(setAssistantScoring(questions, question.externalId, analysisType, { scoringMode: "standard", correctAnswers: event.target.checked ? [...correct, value] : correct.filter(item => item !== value) }))} />{jotformDisplayText(value)}</label>)}{showErrors && !correct.length && <p role="alert" className="text-sm text-danger">{sgeTranslate("languageAudit.174")}</p>}</fieldset> : <TextField aria-label={`Respuesta correcta ${labels[analysisType]}: ${question.text}`} error={showErrors && !correct.length ? "Indica la respuesta correcta." : undefined} value={rule?.correctAnswer ?? ""} onChange={event => onChange(setAssistantScoring(questions, question.externalId, analysisType, { correctAnswer: event.target.value || null, scoringMode: "standard" }))} />}
      <p className="text-xs">{sgeTranslate("languageAudit.175")}{" "}{rule?.maxScore ?? "el máximo indicado"}{" "}{sgeTranslate("languageAudit.176")}</p>
      {question.options.length > 0 && <details><summary className="cursor-pointer text-sm">{translateScreen("assistant.extra14")}</summary>{question.options.map(value => <label key={value} className="flex items-center gap-2 text-xs"><input type="checkbox" aria-label={`No puntuable ${labels[analysisType]}: ${question.text} / ${value}`} checked={rule?.excludedOptions?.includes(value) ?? false} disabled={correct.includes(value) && !rule?.excludedOptions?.includes(value)} onChange={event => onChange(setAssistantScoring(questions, question.externalId, analysisType, { scoringMode: "standard", excludedOptions: event.target.checked ? [...(rule?.excludedOptions ?? []), value] : (rule?.excludedOptions ?? []).filter(item => item !== value) }))} />{jotformDisplayText(value)}</label>)}</details>}
    </> : <>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" aria-label={`Puntuación inversa ${labels[analysisType]}: ${question.text}`} checked={rule?.inverse ?? !rule} onChange={event => onChange(setAssistantScoring(questions, question.externalId, analysisType, { inverse: event.target.checked, scoringMode: "ordered_scale" }))} />{translateScreen("interface.long18")}</label>
      <p className="text-xs">{(rule?.inverse ?? !rule) ? "Máximo en la última opción." : "Máximo en la primera opción (de mayor a menor)."}{translateScreen("interface.long19")}.</p>
      <ul className="space-y-1" aria-label={`Puntos por respuesta ${labels[analysisType]}: ${question.text}`}>{scaleOptionPoints(question.options, rule?.maxScore ?? null, rule?.inverse, rule?.excludedOptions).map(option => <li key={option.value} className="space-y-1 rounded border p-2"><div className="flex justify-between gap-2"><span className="min-w-0 break-words">{jotformDisplayText(option.value)}</span><span className="shrink-0">{rule?.excludedOptions?.includes(option.value) ? "No puntuable" : option.score === null ? "Pendiente" : `${formatDisplayNumber(option.score)} puntos`}</span></div><label className="flex items-center gap-2 text-xs"><input type="checkbox" aria-label={`No puntuable ${labels[analysisType]}: ${question.text} / ${option.value}`} checked={rule?.excludedOptions?.includes(option.value) ?? false} onChange={event => onChange(setAssistantScoring(questions, question.externalId, analysisType, { scoringMode: "ordered_scale", excludedOptions: event.target.checked ? [...(rule?.excludedOptions ?? []), option.value] : (rule?.excludedOptions ?? []).filter(value => value !== option.value) }))} />{sgeTranslate("languageAudit.177")}</label></li>)}</ul>
      {!question.options.length && <p role="alert">{sgeTranslate("languageAudit.178")}</p>}
    </>}
    {rule && !compatible && <Button size="sm" variant="secondary" onClick={() => onChange(setAssistantScoring(questions, question.externalId, analysisType, { scoringMode: mode }))}>{sgeTranslate("languageAudit.179")}</Button>}
  </div>;
}

export function AnalysisWeightsSummary({ questions, weights, includeIaa, instrumentMode = false }: { questions: Question[]; weights: AnalysisWeights; includeIaa: boolean; instrumentMode?: boolean }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  return <section className="space-y-2"><h3 className="font-semibold">{instrumentMode ? "Distribución del instrumento" : "Distribución por análisis (provisional)"}</h3>{(instrumentMode ? ["pre_post" as const] : ANALYSIS_TYPES).map(type => {
    const active = activeAnalysisWeights(questions, weights, type, includeIaa);
    const categories = [...new Set(active.subcategoryWeights.map(item => item.category))];
    const percentage = (weight: number | null | undefined) => weight == null ? "Pendiente" : `${weight}%`;
    return <div key={type} className="space-y-2">
      <p className="text-sm">{sgeTranslate("languageAudit.180")}{" "}{weights.find(item => item.analysisType === type)?.standardDeviation === "sample" ? "Muestral" : weights.find(item => item.analysisType === type)?.standardDeviation === "population" ? "Poblacional" : "Desactivada"}</p>
      {!instrumentMode && <h4 className="text-sm font-semibold">{labels[type]}</h4>}
      {!categories.length && <p className="text-sm">{sgeTranslate("languageAudit.181")}</p>}
      <div className="grid gap-3 sm:grid-cols-2">{categories.map(category => <section key={category} className="min-w-0 rounded border">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-gray-50 px-3 py-2">
          <h5 className="break-words text-sm font-semibold">{category}</h5>
          {includeIaa && <span className="text-xs">{sgeTranslate("languageAudit.182")}{" "}{percentage(active.categoryWeights.find(item => item.category === category)?.weight)}</span>}
        </div>
        <dl className="divide-y px-3 text-sm">{active.subcategoryWeights.filter(item => item.category === category).map(item => <div key={item.subcategory} className="flex justify-between gap-3 py-2">
          <dt className="min-w-0 break-words">{item.subcategory}</dt><dd className="shrink-0 font-medium tabular-nums">{percentage(item.weight)}</dd>
        </div>)}</dl>
      </section>)}</div>
    </div>;
  })}</section>;
}

export function SetupAnalysisScoring({ questions, onChange, weights = [], onWeightsChange, includeIaa = true, reuseScope, instrumentMode = false, focusRequest, onFocusHandled, showErrors = true, view = "all" }: { showErrors?: boolean; view?: "all" | "groups" | "questions"; onFocusHandled?: () => void; focusRequest?: { id: string; request: number } | null; instrumentMode?: boolean; reuseScope?: AnalysisReuseScope | undefined; questions: Question[]; onChange: (questions: SurveySetupQuestion[]) => void; weights?: AnalysisWeights; onWeightsChange?: (weights: AnalysisWeights) => void; includeIaa?: boolean }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const [analysisType, setAnalysisType] = useState<AnalysisType>("pre_post");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"all" | "ready" | "pending">("all");
  const [category, setCategory] = useState("");
  const [confirmInverse, setConfirmInverse] = useState(false);
  const [inverseMessage, setInverseMessage] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const rows = questions.filter(question => configuredForAnalysis(question, analysisType));
  const inverseCandidates = invertAllCompatibleScales(questions, analysisType).filter((question, index) => question !== questions[index]).length;
  const activeWeights = activeAnalysisWeights(questions, weights, analysisType, includeIaa);
  const categories = [...new Set(rows.map(question => questionClassification(question)?.category).filter((value): value is string => !!value))].sort((a, b) => a.localeCompare(b, "es"));
  const ready = new Set(rows.filter(question => assistantScoringReady([question], analysisType)).map(question => question.externalId));
  const pending = rows.length - ready.size;
  // Keep the focused row visible until the user finishes editing it.
  const visibleRows = rows.filter(question => (!category || questionClassification(question)?.category === category) && (status === "all" || question.externalId === editingId || ready.has(question.externalId) === (status === "ready")));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(visibleRows.length / 10)));
  useEffect(() => {
    if (!focusRequest) return;
    const nextPage = scoringQuestionPage(rows.map(question => question.externalId), focusRequest.id);
    if (nextPage === null) return;
    setStatus("all"); setCategory(""); setEditingId(null); setPage(nextPage);
  }, [focusRequest]);
  useEffect(() => {
    if (!focusRequest || category || status !== "all" || currentPage !== scoringQuestionPage(rows.map(question => question.externalId), focusRequest.id)) return;
    const field = document.getElementById(`scoring-question-${focusRequest.id}`);
    if (field) { field.focus(); onFocusHandled?.(); }
  }, [focusRequest, status, category, currentPage]);
  return <section className="sge-scoring-panel space-y-4 rounded-xl border p-4">
    <h3 className="font-semibold">{view === "groups" ? "Ponderaciones por categoría" : view === "questions" ? "Ponderaciones por pregunta" : instrumentMode ? "Puntuación y ponderaciones del instrumento" : "Puntuación y ponderaciones por análisis"}</h3>
    {view !== "groups" && <><p className="text-sm">{translateScreen("interface.long20")}</p>
    <p className="text-sm">{translateScreen("interface.long21")}</p></>}
    {!instrumentMode && <Dropdown label={translateScreen("assistant.extra12")} value={analysisType} options={ANALYSIS_TYPES.map(value => ({ value, label: labels[value] }))} onChange={value => { setAnalysisType(value as AnalysisType); setCategory(""); setPage(1); setEditingId(null); }} />}
    {view !== "questions" && onWeightsChange && <div className="rounded border p-3"><Dropdown label={translateScreen("assistant.extra8")} value={weights.find(item => item.analysisType === analysisType)?.standardDeviation ?? "disabled"} options={[{ value: "disabled", label: translateScreen("assistant.extra9") }, { value: "sample", label: translateScreen("assistant.extra10") }, { value: "population", label: translateScreen("assistant.extra11") }]} onChange={value => {
      if (value === "disabled" || value === "sample" || value === "population") onWeightsChange(setAnalysisWeights(weights, analysisType, { standardDeviation: value }));
    }} /><p className="mt-2 text-sm">{translateScreen("interface.long22")}</p></div>}
    {view !== "questions" && onWeightsChange && <SetupWeightsTable showErrors={showErrors} groupsOnly includeIaa={includeIaa} analysisType={analysisType} questions={rows} categoryWeights={activeWeights.categoryWeights} subcategoryWeights={activeWeights.subcategoryWeights} onCategoryWeightsChange={categoryWeights => onWeightsChange(setAnalysisWeights(weights, analysisType, { categoryWeights }))} onSubcategoryWeightsChange={subcategoryWeights => onWeightsChange(setAnalysisWeights(weights, analysisType, { subcategoryWeights }))} />}
    {view !== "groups" && <><ScoringProposal key={analysisType} questions={questions} analysis={analysisType} onApply={onChange} />
    <ReuseAnalysisScoring key={`${analysisType}-${reuseScope?.organizationId}-${reuseScope?.surveyType}-${reuseScope?.formId}`} scope={reuseScope} questions={questions} target={analysisType} onApply={onChange} instrumentMode={instrumentMode} />
    <div className="rounded border p-3 text-sm"><p>{translateScreen("interface.long23")}</p><Button className="mt-2" variant="secondary" disabled={!inverseCandidates} onClick={() => setConfirmInverse(true)}>{sgeTranslate("languageAudit.183")}{inverseCandidates})</Button>{inverseMessage && <p role="status" className="mt-2">{inverseMessage}</p>}</div>
    <Modal open={confirmInverse} title={sgeTranslate("languageAudit.184")} onClose={() => setConfirmInverse(false)} footer={<><Button variant="ghost" onClick={() => setConfirmInverse(false)}>{translateScreen("unregistered.cancel")}</Button><Button onClick={() => { const next = invertAllCompatibleScales(questions, analysisType); const count = next.filter((question, index) => question !== questions[index]).length; if (count) onChange(next); setInverseMessage(`Se actualizaron ${count} escalas en el borrador. Guarda y registra la nueva versión para aplicar los cambios.`); setConfirmInverse(false); }}>{sgeTranslate("languageAudit.185")}{" "}{inverseCandidates}{" "}{sgeTranslate("languageAudit.186")}</Button></>}><p>{sgeTranslate("languageAudit.187")}{" "}{inverseCandidates}{" "}{sgeTranslate("languageAudit.188")}</p></Modal>
    <div className="sge-scoring-filters">
      <Dropdown label={translateScreen("surveySetup.weightCategory")} value={category} options={[{ value: "", label: translateScreen("reports.allCategories") }, ...categories.map(value => ({ value, label: value }))]} onChange={value => { setCategory(value); setPage(1); setEditingId(null); }} />
      <Dropdown label={translateScreen("assistant.extra18")} value={status} options={[{ value: "all", label: translateScreen("interface.extra5") }, { value: "ready", label: translateScreen("assistant.extra19") }, { value: "pending", label: translateScreen("interface.extra39") }]} onChange={value => { setStatus(value); setPage(1); setEditingId(null); }} />
      <p role="status" className="pb-1 text-sm">{ready.size}{" "}{sgeTranslate("languageAudit.189")}{" "}{pending}{" "}{sgeTranslate("languageAudit.190")}{" "}{visibleRows.length}{" "}{sgeTranslate("languageAudit.191")}{!instrumentMode && <> en {labels[analysisType]}</>}</p>
    </div>
    <div onBlurCapture={event => {
      if (!event.target.closest("tr")?.contains(event.relatedTarget)) setEditingId(null);
    }}>
    <Table rows={visibleRows.slice((currentPage - 1) * 10, currentPage * 10)} keyExtractor={question => question.externalId} emptyText={rows.length ? "No hay preguntas con este estado." : "No hay preguntas evaluables. Revisa el rol de las preguntas en el paso 2."} columns={[
      { key: "text", header: translateScreen("jotformCatalog.question"), render: question => <p className="min-w-48 max-w-md whitespace-pre-wrap break-words">{jotformDisplayText(question.text)}</p> },
      { key: "category", header: translateScreen("surveySetup.categoryAndSubcategory"), render: question => <span>{questionClassification(question)?.category || "—"}<br />{questionClassification(question)?.subcategory || "—"}</span> },
      ...(includeIaa ? [{ key: "weightedMaximum", header: translateScreen("assistant.extra24"), render: (question: Question) => { const classification = questionClassification(question); const peers = rows.filter(item => { const c = questionClassification(item); return c?.category === classification?.category && c?.subcategory === classification?.subcategory; }); const maximum = classification?.category && classification.subcategory ? weightedMaximum(classification.category, classification.subcategory, peers.length, activeWeights.categoryWeights, activeWeights.subcategoryWeights) : null; return maximum ? (Math.ceil((maximum.perQuestion - Number.EPSILON * Math.max(1, Math.abs(maximum.perQuestion)) * 4) * 100) / 100).toFixed(2) : "—"; } }] : []),
      { key: "maxScore", header: translateScreen("interface.extra43"), render: question => <TextField id={`scoring-question-${question.externalId}`} aria-label={`Máximo ${labels[analysisType]}: ${question.text}`} error={showErrors ? (question.analysisScoring?.find(rule => rule.analysisType === analysisType)?.maxScore == null ? "Indica el máximo." : question.analysisScoring!.find(rule => rule.analysisType === analysisType)!.maxScore! < 0 ? "El máximo no puede ser negativo." : undefined) : undefined} type="number" min={0} step="any" readOnly={instrumentMode && includeIaa} className="w-20" onFocus={() => setEditingId(question.externalId)} value={question.analysisScoring?.find(rule => rule.analysisType === analysisType)?.maxScore ?? ""} onChange={event => onChange(setAssistantScoring(questions, question.externalId, analysisType, { maxScore: event.target.value === "" ? null : Number(event.target.value) }))} /> },
      { key: "correctAnswer", header: translateScreen("assistant.extra23"), render: question => <div onFocusCapture={() => setEditingId(question.externalId)}><AnalysisAnswerScoring showErrors={showErrors} question={question} questions={questions} analysisType={analysisType} onChange={onChange} /></div> },
      { key: "status", header: translateScreen("surveys.filter.status"), render: question => ready.has(question.externalId) ? "Configurada" : "Pendiente" },
    ]} />
    </div>
    <Pagination meta={{ page: currentPage, pageSize: 10, total: visibleRows.length, totalPages: Math.ceil(visibleRows.length / 10) }} onPageChange={setPage} /></>}
  </section>;
}
