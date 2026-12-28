import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { formatDisplayNumber } from "../../shared/format-number";
import { jotformDisplayText } from "./jotform-display";
import { useId, useState } from "react";
import { equalWeights, scoringGroups, questionClassification, type AnalysisType, type CategoryWeightSetting, type QuestionVisibility, type SubcategoryWeightSetting, type SurveySetupQuestion } from "@epi/shared";
import { useEffect } from "react";
import { Button, Dropdown, Label, Pagination, Table, TextField } from "@epi/ui";
import { useI18n } from "../../lib/i18n";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";

type Question = SurveySetupQuestion & { options: string[]; visibility?: QuestionVisibility };
const displayMaximum = (value: number | null) => value === null ? "—" : (Math.ceil((value - Number.EPSILON * Math.max(1, Math.abs(value)) * 4) * 100) / 100).toFixed(2);
const evaluable = (question: Question) => (question.role ?? "SCORED") === "SCORED" && question.type !== "OPEN_TEXT";
const group = (question: Question) => JSON.stringify([question.weight?.category.trim(), question.weight?.subcategory?.trim() || null]);
export function questionInfluence(question: Question, questions: Question[]): number | null {
  if (!evaluable(question) || !question.weight?.category.trim()) return null;
  const peers = questions.filter(peer => evaluable(peer) && group(peer) === group(question));
  return peers.length ? 100 / peers.length : null;
}

export function weightedMaximum(category: string, subcategory: string, count: number, categoryWeights: CategoryWeightSetting[], subcategoryWeights: SubcategoryWeightSetting[]) {
  const categoryPoints = categoryWeights.find(item => item.category === category)?.weight;
  const subcategoryPercent = subcategoryWeights.find(item => item.category === category && item.subcategory === subcategory)?.weight;
  if (categoryPoints == null || subcategoryPercent == null || !Number.isFinite(categoryPoints) || !Number.isFinite(subcategoryPercent) || categoryPoints < 0 || categoryPoints > 100 || subcategoryPercent < 0 || subcategoryPercent > 100 || count <= 0) return null;
  const total = categoryPoints * subcategoryPercent / 100;
  return { total, perQuestion: total / count };
}

export function SetupWeightsTable({ showErrors = true, groupsOnly = false, includeIaa = true, analysisType = "pre_post", questions, categoryWeights = [], subcategoryWeights = [], onQuestionChange, onChange, onCategoryWeightsChange = () => {}, onSubcategoryWeightsChange = () => {} }: {
  showErrors?: boolean;
  groupsOnly?: boolean;
  includeIaa?: boolean;
  analysisType?: AnalysisType;
  questions: Question[];
  categoryWeights?: CategoryWeightSetting[];
  subcategoryWeights?: SubcategoryWeightSetting[];
  onQuestionChange?: (question: Question) => void;
  onChange?: (question: Question) => void;
  onCategoryWeightsChange?: (weights: CategoryWeightSetting[]) => void;
  onSubcategoryWeightsChange?: (weights: SubcategoryWeightSetting[]) => void;
}) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const { t } = useI18n();
  const id = useId();
  const [page, setPage] = useState(1);
  const rows = questions.filter(evaluable);
  const groups = scoringGroups(questions);
  const categories = [...new Set(groups.map(group => group.category))];
  useEffect(() => {
    if (groupsOnly) return;
    const nextCategories = includeIaa ? categories.map(category => categoryWeights.find(item => item.category === category) ?? { category, weight: null }) : [];
    const nextSubcategories = groups.map(group => subcategoryWeights.find(item => item.category === group.category && item.subcategory === group.subcategory) ?? { category: group.category, subcategory: group.subcategory, weight: null });
    if (JSON.stringify(nextCategories) !== JSON.stringify(categoryWeights)) onCategoryWeightsChange(nextCategories);
    if (JSON.stringify(nextSubcategories) !== JSON.stringify(subcategoryWeights)) onSubcategoryWeightsChange(nextSubcategories);
  }, [questions, categoryWeights, subcategoryWeights, includeIaa, groupsOnly]);
  const totalPages = Math.ceil(rows.length / 10);
  const currentPage = Math.min(page, Math.max(1, totalPages));
  function update(question: Question, patch: Partial<NonNullable<Question["weight"]>>) {
    (onQuestionChange ?? onChange)?.({ ...question, weight: { category: "", subcategory: null, maxScore: null, correctAnswer: null, factor: 1, ...question.weight, ...patch } });
  }
  function groupMaxima(category: string, subcategory?: string) {
    const matching = rows.filter(question => {
      const classification = questionClassification(question);
      return classification?.category?.trim() === category && (subcategory === undefined || classification.subcategory?.trim() === subcategory);
    });
    const values = matching.map(question => {
      const rule = question.analysisScoring?.find(item => item.analysisType === analysisType);
      const maximum = rule ? rule.maxScore : question.analysisScoring?.length ? null : question.weight?.maxScore;
      return maximum != null && Number.isFinite(maximum) && maximum >= 0 ? maximum : null;
    });
    const configured = values.filter((value): value is number => value !== null);
    return {
      maximum: configured.length ? Math.max(...configured) : null,
      total: values.length && configured.length === values.length ? configured.reduce((sum, value) => sum + value, 0) : null,
    };
  }
  return <div className="space-y-3">
    <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">{translateScreen("interface.long24")}</p>
    <Label variant="subtitle">{translateScreen("assistant.extra1")}</Label>
    {categories.map(category => {
      const categoryGroups = groups.filter(group => group.category === category);
      const sum = subcategoryWeights.filter(item => item.category === category).reduce((total, item) => total + (item.weight ?? 0), 0);
      const points = categoryWeights.find(item => item.category === category)?.weight ?? null;
      return <section key={category} className="space-y-2 rounded border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{category} · total: {formatDisplayNumber(sum)}%</h3>{includeIaa && <TextField label={`Puntos de ${category}`} aria-label={`Puntos de ${category}`} type="number" min={0} max={Math.max(0, 100 - categoryWeights.filter(item => item.category !== category).reduce((total, item) => total + (item.weight ?? 0), 0))} step="any" value={points ?? ""} onChange={event => { const value = event.target.value === "" ? null : Number(event.target.value); const available = Math.max(0, 100 - categoryWeights.filter(item => item.category !== category).reduce((total, item) => total + (item.weight ?? 0), 0)); if (value !== null && (!Number.isFinite(value) || value < 0 || value > available)) return; onCategoryWeightsChange([...categoryWeights.filter(item => item.category !== category), { category, weight: value }]); }} />}<Button size="sm" variant="secondary" onClick={() => {
          const equal = equalWeights(categoryGroups.map(group => ({ category, subcategory: group.subcategory })));
          onSubcategoryWeightsChange([...subcategoryWeights.filter(item => item.category !== category), ...equal]);
        }}>{translateScreen("assistant.extra0")}</Button></div>
        <Table rows={categoryGroups} keyExtractor={group => group.subcategory} columns={[
          { key: "subcategory", header: translateScreen("scoring.table.subcategory") },
          { key: "questionCount", header: translateScreen("surveySetup.step2"), align: "right" },
          { key: "weight", header: translateScreen("assistant.extra4"), render: group => <TextField aria-label={`Peso de ${category} / ${group.subcategory}`} error={showErrors && subcategoryWeights.find(item => item.category === category && item.subcategory === group.subcategory)?.weight == null ? "Indica un porcentaje." : undefined} type="number" min={0} max={100} step="any" value={subcategoryWeights.find(item => item.category === category && item.subcategory === group.subcategory)?.weight ?? ""} onChange={event => {
            const weight = event.target.value === "" ? null : Number(event.target.value);
            onSubcategoryWeightsChange([...subcategoryWeights.filter(item => !(item.category === category && item.subcategory === group.subcategory)), { category, subcategory: group.subcategory, weight }]);
          }} /> },
          { key: "maxQuestion", header: translateScreen("interface.extra21"), align: "right", render: group => displayMaximum(includeIaa ? weightedMaximum(category, group.subcategory, group.questionCount, categoryWeights, subcategoryWeights)?.perQuestion ?? null : groupMaxima(category, group.subcategory).maximum) },
          { key: "maxSubcategory", header: translateScreen("assistant.extra5"), align: "right", render: group => displayMaximum(includeIaa ? weightedMaximum(category, group.subcategory, group.questionCount, categoryWeights, subcategoryWeights)?.total ?? null : groupMaxima(category, group.subcategory).total) },
        ]} />
        <p className={`text-sm ${Math.abs(sum - 100) < 1e-8 ? "text-green-700" : "text-amber-700"}`}>{Math.abs(sum - 100) < 1e-8 ? "Suma 100%" : "La suma de las subcategorías debe ser 100%."}{" "}{sgeTranslate("languageAudit.288")}{" "}{displayMaximum(includeIaa ? points : groupMaxima(category).total)}</p>
      </section>;
    })}
    {includeIaa && <>
    <p className="text-sm">{sgeTranslate("languageAudit.289")}{" "}{formatDisplayNumber(categoryWeights.reduce((sum, item) => sum + (item.weight ?? 0), 0))}{" "}{sgeTranslate("languageAudit.290")}{" "}{formatDisplayNumber(100 - categoryWeights.reduce((sum, item) => sum + (item.weight ?? 0), 0))}</p>
    </>}
    {!groupsOnly && <>
    <Label variant="subtitle">{translateScreen("interface.long25")}</Label>
    <Table rows={rows.slice((currentPage - 1) * 10, currentPage * 10)} keyExtractor={question => question.externalId} emptyText={t("jotformCatalog.noQuestions")} columns={[
      { key: "category", header: t("surveySetup.categoryAndSubcategory"), render: question => <div className="max-w-36 break-words"><p>{question.weight?.category || "—"}</p><p className="text-xs text-gray-500">{question.weight?.subcategory}</p></div> },
      { key: "text", header: t("jotformCatalog.question"), render: question => <div>{(question.visibility?.hidden || !!question.visibility?.rules.length) && <span className="text-xs text-amber-700">{sgeTranslate("languageAudit.291")}</span>}<details className="w-44"><summary className="cursor-pointer truncate" title={jotformDisplayText(question.text)}>{jotformDisplayText(question.text)}</summary><p className="mt-2 whitespace-pre-wrap break-words">{jotformDisplayText(question.text)}</p></details></div> },
      { key: "maxScore", header: translateScreen("interface.extra43"), render: question => <TextField id={`${id}-${question.externalId}-max`} aria-label={`Máximo de escala: ${question.text}`} className="w-20" type="number" min={0} step="any" value={question.weight?.maxScore ?? ""} onChange={event => update(question, { maxScore: event.target.value === "" ? null : Number(event.target.value) })} /> },
      { key: "calculatedMaximum", header: sgeTranslate("languageAudit.292"), render: question => displayMaximum(groupMaxima(questionClassification(question)?.category ?? "", questionClassification(question)?.subcategory ?? "").maximum) },
      { key: "subcategoryWeight", header: sgeTranslate("languageAudit.293"), render: question => {
        const weight = subcategoryWeights.find(item => item.category === question.weight?.category && item.subcategory === question.weight?.subcategory)?.weight;
        return weight == null || !Number.isFinite(weight) || weight < 0 || weight > 100 ? "—" : `${weight}%`;
      } },
      { key: "answer", header: t("surveySetup.correctOrScale"), render: question => question.type === "ONE_ANSWER" ? question.options.length ? <Dropdown id={`${id}-${question.externalId}-answer`} aria-label={`${t("surveySetup.weightAnswer")}: ${question.text}`} value={question.weight?.correctAnswer ?? ""} options={[{ value: "", label: t("surveySetup.select") }, ...question.options.map(value => ({ value, label: jotformDisplayText(value) }))]} onChange={value => update(question, { correctAnswer: value || null })} /> : <TextField id={`${id}-${question.externalId}-answer`} aria-label={`${t("surveySetup.weightAnswer")}: ${question.text}`} value={question.weight?.correctAnswer ?? ""} onChange={event => update(question, { correctAnswer: event.target.value || null })} /> : <span>{t(`surveySetup.types.${question.type}`)}</span> },
      { key: "influence", header: t("surveySetup.influence"), render: question => {
        const match = groups.find(item => item.category === question.weight?.category && item.subcategory === question.weight?.subcategory);
        return <span>{match ? `${formatDisplayNumber(100 / match.questionCount)}%` : "—"}</span>;
      } },
    ]} />
    <Pagination meta={{ page: currentPage, pageSize: 10, total: rows.length, totalPages }} onPageChange={setPage} />
    </>}
  </div>;
}
