import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { Skeleton } from "@epi/ui";
import { formatDisplayNumber } from "../../shared/format-number";
import { jotformDisplayText } from "./jotform-display";
import { CourseCalculationWarnings } from "./CourseCalculationWarnings";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { courseResponseCoverage, CourseResultsQuerySchema, type CourseResultsDto, type PrePostBase } from "@epi/shared";
import { Button, Card, DatePicker, Label, Modal, Table } from "@epi/ui";
import { CourseComparison } from "./CourseComparison";
import { surveyApi } from "./api";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";
const number = (value: number | null) => value === null ? "Sin datos" : formatDisplayNumber(value);
function Base({ base }: { base: PrePostBase }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  return <div className="min-w-48 space-y-1 text-sm"><p>{base.valid}{" "}{sgeTranslate("languageAudit.93")}</p><p>{sgeTranslate("languageAudit.94")}{" "}{number(base.points)}</p><p>{translateScreen("results.extra25")} {number(base.applicableMaximum)}</p><p>{sgeTranslate("languageAudit.95")}{" "}{base.blank}{" "}{sgeTranslate("languageAudit.96")}{" "}{base.nonScorable}</p><p>{sgeTranslate("languageAudit.97")}{" "}{base.invalid}{" "}{sgeTranslate("languageAudit.98")}{" "}{base.configurationPending}{" "}{sgeTranslate("languageAudit.99")}{" "}{base.zeroMaximum}</p>{base.valid > 0 && (base.points === null || base.applicableMaximum === null) && <p role="alert">{translateScreen("results.extra26")}</p>}</div>;
}
export function CourseResultsView({ result, availableCategories, hideCategorySelector = false, details, onDetailsClose }: { result: CourseResultsDto; availableCategories?: string[] | undefined; hideCategorySelector?: boolean; details?: "warnings" | "methodology" | null; onDetailsClose?: () => void }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const [localDetails, setLocalDetails] = useState<"warnings" | "methodology" | null>(null);
  const activeDetails = onDetailsClose ? details : localDetails;
  const closeDetails = () => { if (onDetailsClose) onDetailsClose(); else setLocalDetails(null); };
  const coverage = (<>
    <Card><h2 className="font-semibold">{translateScreen("results.extra27")}</h2><div className="mt-3"><p className="mb-3 text-sm">{translateScreen("results.extra28")}</p><Table rows={[{ moment: "Pre", receipts: result.preReceipts, expected: result.expectedParticipantsPre }, { moment: "Post", receipts: result.postReceipts, expected: result.expectedParticipantsPost }]} keyExtractor={row => row.moment} columns={[
      { key: "moment", header: translateScreen("review.moment") }, { key: "expected", header: sgeTranslate("languageAudit.100"), render: row => row.expected ?? "Sin definir" }, { key: "receipts", header: sgeTranslate("languageAudit.101") },
      { key: "percent", header: sgeTranslate("languageAudit.102"), render: row => { const coverage = courseResponseCoverage(row.receipts, row.expected); return coverage.percent === null ? "Sin definir" : `${number(coverage.percent)}%`; } },
      { key: "threshold", header: sgeTranslate("languageAudit.103"), render: row => { const coverage = courseResponseCoverage(row.receipts, row.expected); return coverage.meetsThreshold === null ? "Sin definir" : coverage.meetsThreshold ? "Alcanza el umbral" : "Por debajo del umbral"; } },
    ]} />{(result.expectedParticipantsPre !== null && result.preReceipts > result.expectedParticipantsPre || result.expectedParticipantsPost !== null && result.postReceipts > result.expectedParticipantsPost) && <p role="alert">{translateScreen("results.extra29")}</p>}</div></Card>
  </>);
  return <div className="space-y-4">
    {!onDetailsClose && <div className="flex flex-wrap gap-2"><Button variant="ghost" onClick={() => setLocalDetails("warnings")}>{translateScreen("interface.extra29")}</Button><Button variant="ghost" onClick={() => setLocalDetails("methodology")}>{translateScreen("interface.extra6")}</Button></div>}
    <CourseComparison result={result} availableCategories={availableCategories} hideCategorySelector={hideCategorySelector} coverage={coverage} />
    <Modal open={activeDetails === "warnings"} onClose={closeDetails} title={sgeTranslate("languageAudit.104")} width="60rem"><CourseCalculationWarnings result={result} /></Modal>
    <Modal open={activeDetails === "methodology"} onClose={closeDetails} title={translateScreen("interface.extra6")} width="60rem">
<Card><details><summary className="cursor-pointer font-semibold">{translateScreen("results.extra30")}</summary><div className="mt-3"><h2 className="text-lg font-semibold">{result.name}</h2><p>{result.school} · {result.activity}</p><p className="text-sm">{translateScreen("results.extra31")} {result.revision}{sgeTranslate("languageAudit.105")}{" "}{new Date(result.calculatedAt).toLocaleString("es")}{sgeTranslate("languageAudit.106")}</p><p className="mt-2">Pre: {result.preReceipts} · Post: {result.postReceipts}{" "}{sgeTranslate("languageAudit.107")}{" "}{result.excludedReceipts}{" "}{sgeTranslate("languageAudit.108")}{" "}{result.contextPendingReceipts}{" "}{sgeTranslate("languageAudit.109")}{" "}{result.sourcePendingReceipts}</p><p>{sgeTranslate("languageAudit.110")}{" "}{result.complementaryReceipts}{" "}{sgeTranslate("languageAudit.111")}{" "}{result.unsupportedVersionReceipts}</p></div></details></Card>
    {result.schoolDistribution && (result.schoolDistribution.length > 1 || result.schoolDistribution.some(item => !item.school)) && <Card><details><summary className="cursor-pointer font-semibold">{sgeTranslate("languageAudit.112")}{" "}{result.schoolDistribution.length}{" "}{sgeTranslate("languageAudit.113")}</summary><div className="mt-3"><p>{translateScreen("results.extra32")}</p><ul className="list-disc pl-5">{result.schoolDistribution.map(item => <li key={item.school ?? "sin-escuela"}>{item.count} {item.school ? `indicaron ${item.school}` : "no indicaron escuela"}</li>)}</ul></div></details></Card>}
    <div className="space-y-3">
    <Card><details><summary className="cursor-pointer font-semibold">{translateScreen("results.extra33")}</summary><div className="mt-3"><p>{sgeTranslate("languageAudit.114")}{" "}{result.coverageThreshold}%.</p><ul className="list-disc space-y-1 pl-5 text-sm">{result.pending.map(text => <li key={text}>{text}</li>)}</ul><p className="mt-2 text-sm">{translateScreen("results.extra34")}</p></div></details></Card>
    <Card><details><summary className="cursor-pointer font-semibold">{translateScreen("results.extra35")}</summary><p className="my-2 text-sm">{translateScreen("results.extra36")}</p>{result.distributions.map(distribution => <section key={distribution.definitionId} className="my-3"><h3>{distribution.instrument} · v{distribution.version}</h3><p>{sgeTranslate("languageAudit.115")}{" "}{distribution.categoryWeights?.map(item => `${item.category}: ${item.weight === null ? "Pendiente" : `${number(item.weight)}%`}`).join(" · ") || "Sin distribución configurada"}</p><p>{sgeTranslate("languageAudit.116")}{" "}{distribution.subcategoryWeights?.map(item => `${item.category} / ${item.subcategory}: ${item.weight === null ? "Pendiente" : `${number(item.weight)}%`}`).join(" · ") || "Sin distribución configurada"}</p></section>)}</details></Card>
    <Card><details><summary className="cursor-pointer font-semibold">{translateScreen("results.extra37")}</summary><Table rows={result.groups} pageSize={10} keyExtractor={row => JSON.stringify([row.definitionId, row.category, row.subcategory])} emptyText={sgeTranslate("languageAudit.117")} columns={[
      { key: "group", header: sgeTranslate("languageAudit.118"), render: row => <div>{row.category ?? "Categoría pendiente"}<p>{row.subcategory ?? "Subcategoría pendiente"}</p><p className="text-xs">{row.instrument} · v{row.version}</p></div> },
      ...(["pre", "post"] as const).map(moment => ({ key: moment, header: moment === "pre" ? "Base Pre" : "Base Post", render: (row: CourseResultsDto["groups"][number]) => <div className="min-w-48"><p>{row[moment].receipts}{" "}{sgeTranslate("languageAudit.119")}{" "}{row[moment].validAnswers}{" "}{sgeTranslate("languageAudit.120")}</p><p>{sgeTranslate("languageAudit.121")}{" "}{row[moment].complete}</p><p>{sgeTranslate("languageAudit.122")}{" "}{row[moment].incomplete}</p><p>{sgeTranslate("languageAudit.123")}{" "}{row[moment].withoutData}</p></div> })),
    ]} /></details></Card>
    <Card><details><summary className="cursor-pointer font-semibold">{translateScreen("results.extra38")}</summary><Table rows={result.questions} pageSize={10} keyExtractor={row => row.id} emptyText={sgeTranslate("languageAudit.124")} columns={[
      { key: "question", header: sgeTranslate("languageAudit.125"), render: row => <div className="w-60"><p className="truncate" title={jotformDisplayText(row.text)}>{jotformDisplayText(row.text)}</p><p className="text-xs">{row.instrument} · v{row.version}</p><p>{row.category ?? "Pendiente"} / {row.subcategory ?? "Pendiente"}</p></div> },
      { key: "rule", header: sgeTranslate("languageAudit.126"), render: row => <div className="w-56"><p>{row.rule}{" "}{sgeTranslate("languageAudit.127")}{" "}{number(row.maximum)}</p><details><summary>{translateScreen("results.extra39")}</summary><ul>{row.options.map(option => <li key={option.value}>{jotformDisplayText(option.value)}: {option.score === null ? "No puntuable" : number(option.score)}</li>)}</ul></details></div> },
      { key: "pre", header: "Pre", render: row => <Base base={row.pre} /> }, { key: "post", header: "Post", render: row => <Base base={row.post} /> },
    ]} /></details></Card></div>
    </Modal>
  </div>;
}
export function CourseResultsPage() {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const { id } = useParams(); const [result, setResult] = useState<CourseResultsDto | null>(null); const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [refresh, setRefresh] = useState(0); const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false; setResult(null); setError(null);
    const input = { ...(from ? { from } : {}), ...(to ? { to } : {}) }; const parsed = CourseResultsQuerySchema.safeParse(input);
    if (!parsed.success || !id) { setError("Revisa el curso y el rango de fechas"); setLoading(false); return; }
    setLoading(true); const query = new URLSearchParams(input);
    void surveyApi.courseResults(id, `?${query}`).then(data => { if (!cancelled) setResult(data); }).catch(error => { if (!cancelled) setError(error instanceof Error ? error.message : "No se pudieron consultar las bases"); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, from, to, refresh]);
  return <div className="space-y-4"><Label variant="title">{sgeTranslate("languageAudit.128")}</Label><Link className="sge-action-link" to={id ? `/courses?${new URLSearchParams({ courseId: id })}` : "/courses"}>{sgeTranslate("languageAudit.129")}</Link><Card><p className="mb-2 text-sm">{translateScreen("results.extra40")}</p><div className="flex flex-wrap items-end gap-3"><DatePicker label={translateScreen("interface.extra23")} value={from} onChange={setFrom} /><DatePicker label={translateScreen("interface.extra24")} value={to} onChange={setTo} /><Button variant="secondary" disabled={loading} onClick={() => setRefresh(value => value + 1)}>{sgeTranslate("languageAudit.130")}</Button></div></Card>{loading && <Skeleton />}{error && <p role="alert">{error}</p>}{result && <CourseResultsView result={result} />}</div>;
}
