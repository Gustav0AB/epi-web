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
const number = (value: number | null) => value === null ? "Sin datos" : formatDisplayNumber(value);
function Base({ base }: { base: PrePostBase }) {
  return <div className="min-w-48 space-y-1 text-sm"><p>{base.valid} puntuables</p><p>Puntos sumados: {number(base.points)}</p><p>Máximo respondido: {number(base.applicableMaximum)}</p><p>Blancos/ausentes: {base.blank} · No puntuables: {base.nonScorable}</p><p>Inválidas: {base.invalid} · Regla pendiente: {base.configurationPending} · Máximo cero: {base.zeroMaximum}</p>{base.valid > 0 && (base.points === null || base.applicableMaximum === null) && <p role="alert">El total supera el límite numérico; requiere revisión.</p>}</div>;
}
export function CourseResultsView({ result, availableCategories, hideCategorySelector = false, details, onDetailsClose }: { result: CourseResultsDto; availableCategories?: string[] | undefined; hideCategorySelector?: boolean; details?: "warnings" | "methodology" | null; onDetailsClose?: () => void }) {
  const [localDetails, setLocalDetails] = useState<"warnings" | "methodology" | null>(null);
  const activeDetails = onDetailsClose ? details : localDetails;
  const closeDetails = () => { if (onDetailsClose) onDetailsClose(); else setLocalDetails(null); };
  const coverage = (<>
    <Card><h2 className="font-semibold">Cobertura de respuestas</h2><div className="mt-3"><p className="mb-3 text-sm">Base manual por curso y momento, sin mínimo adicional de muestra. Cada base corresponde al curso completo, incluso al filtrar fechas. Se cuentan envíos admitidos, no personas únicas. Alcanzar 80% no publica el reporte.</p><Table rows={[{ moment: "Pre", receipts: result.preReceipts, expected: result.expectedParticipantsPre }, { moment: "Post", receipts: result.postReceipts, expected: result.expectedParticipantsPost }]} keyExtractor={row => row.moment} columns={[
      { key: "moment", header: "Momento" }, { key: "expected", header: "Participantes esperados", render: row => row.expected ?? "Sin definir" }, { key: "receipts", header: "Envíos admitidos" },
      { key: "percent", header: "Cobertura", render: row => { const coverage = courseResponseCoverage(row.receipts, row.expected); return coverage.percent === null ? "Sin definir" : `${number(coverage.percent)}%`; } },
      { key: "threshold", header: "Umbral 80%", render: row => { const coverage = courseResponseCoverage(row.receipts, row.expected); return coverage.meetsThreshold === null ? "Sin definir" : coverage.meetsThreshold ? "Alcanza el umbral" : "Por debajo del umbral"; } },
    ]} />{(result.expectedParticipantsPre !== null && result.preReceipts > result.expectedParticipantsPre || result.expectedParticipantsPost !== null && result.postReceipts > result.expectedParticipantsPost) && <p role="alert">Los envíos superan los participantes esperados; revisa la base y posibles duplicados.</p>}</div></Card>
  </>);
  return <div className="space-y-4">
    {!onDetailsClose && <div className="flex flex-wrap gap-2"><Button variant="ghost" onClick={() => setLocalDetails("warnings")}>Advertencias</Button><Button variant="ghost" onClick={() => setLocalDetails("methodology")}>Metodología y trazabilidad</Button></div>}
    <CourseComparison result={result} availableCategories={availableCategories} hideCategorySelector={hideCategorySelector} coverage={coverage} />
    <Modal open={activeDetails === "warnings"} onClose={closeDetails} title="Advertencias del cálculo" width="60rem"><CourseCalculationWarnings result={result} /></Modal>
    <Modal open={activeDetails === "methodology"} onClose={closeDetails} title="Metodología y trazabilidad" width="60rem">
<Card><details><summary className="cursor-pointer font-semibold">Resumen y procedencia del cálculo</summary><div className="mt-3"><h2 className="text-lg font-semibold">{result.name}</h2><p>{result.school} · {result.activity}</p><p className="text-sm">Consulta de reglas y respuestas vinculadas a la revisión {result.revision}. Calculado: {new Date(result.calculatedAt).toLocaleString("es")}. Los conteos son envíos, sin seguimiento individual.</p><p className="mt-2">Pre: {result.preReceipts} · Post: {result.postReceipts} · Excluidos: {result.excludedReceipts} · Contexto por revisar: {result.contextPendingReceipts} · Origen por revisar: {result.sourcePendingReceipts}</p><p>Complementarios: {result.complementaryReceipts} · Versión no compatible con E1: {result.unsupportedVersionReceipts}</p></div></details></Card>
    {result.schoolDistribution && (result.schoolDistribution.length > 1 || result.schoolDistribution.some(item => !item.school)) && <Card><details><summary className="cursor-pointer font-semibold">Escuelas detectadas · {result.schoolDistribution.length} grupos</summary><div className="mt-3"><p>Revisa las escuelas indicadas por los participantes de este curso.</p><ul className="list-disc pl-5">{result.schoolDistribution.map(item => <li key={item.school ?? "sin-escuela"}>{item.count} {item.school ? `indicaron ${item.school}` : "no indicaron escuela"}</li>)}</ul></div></details></Card>}
    <div className="space-y-3">
    <Card><details><summary className="cursor-pointer font-semibold">Metodología y estado de los resultados</summary><div className="mt-3"><p>Cambio relativo Pre/Post: metodología aprobada. La selección y ponderación del IAA corto y largo están pendientes de confirmación. Cobertura: umbral aprobado {result.coverageThreshold}%.</p><ul className="list-disc space-y-1 pl-5 text-sm">{result.pending.map(text => <li key={text}>{text}</li>)}</ul><p className="mt-2 text-sm">Los puntos sumados se muestran por pregunta para verificar su regla. No equivalen al resultado agregado de una subcategoría o categoría.</p></div></details></Card>
    <Card><details><summary className="cursor-pointer font-semibold">Distribución guardada por versión</summary><p className="my-2 text-sm">Referencia de la configuración; utilizada en el índice cuando está completa y suma 100%.</p>{result.distributions.map(distribution => <section key={distribution.definitionId} className="my-3"><h3>{distribution.instrument} · v{distribution.version}</h3><p>Categorías: {distribution.categoryWeights?.map(item => `${item.category}: ${item.weight === null ? "Pendiente" : `${number(item.weight)}%`}`).join(" · ") || "Sin distribución configurada"}</p><p>Subcategorías: {distribution.subcategoryWeights?.map(item => `${item.category} / ${item.subcategory}: ${item.weight === null ? "Pendiente" : `${number(item.weight)}%`}`).join(" · ") || "Sin distribución configurada"}</p></section>)}</details></Card>
    <Card><details><summary className="cursor-pointer font-semibold">Bases por subcategoría y versión</summary><Table rows={result.groups} pageSize={10} keyExtractor={row => JSON.stringify([row.definitionId, row.category, row.subcategory])} emptyText="Sin evaluables Pre/Post configurados." columns={[
      { key: "group", header: "Clasificación / origen", render: row => <div>{row.category ?? "Categoría pendiente"}<p>{row.subcategory ?? "Subcategoría pendiente"}</p><p className="text-xs">{row.instrument} · v{row.version}</p></div> },
      ...(["pre", "post"] as const).map(moment => ({ key: moment, header: moment === "pre" ? "Base Pre" : "Base Post", render: (row: CourseResultsDto["groups"][number]) => <div className="min-w-48"><p>{row[moment].receipts} envíos · {row[moment].validAnswers} respuestas puntuables</p><p>Completos: {row[moment].complete}</p><p>Incompletos: {row[moment].incomplete}</p><p>Sin datos puntuables: {row[moment].withoutData}</p></div> })),
    ]} /></details></Card>
    <Card><details><summary className="cursor-pointer font-semibold">Trazabilidad de puntuaciones</summary><Table rows={result.questions} pageSize={10} keyExtractor={row => row.id} emptyText="Sin preguntas evaluables para este análisis." columns={[
      { key: "question", header: "Pregunta / versión", render: row => <div className="w-60"><p className="truncate" title={jotformDisplayText(row.text)}>{jotformDisplayText(row.text)}</p><p className="text-xs">{row.instrument} · v{row.version}</p><p>{row.category ?? "Pendiente"} / {row.subcategory ?? "Pendiente"}</p></div> },
      { key: "rule", header: "Regla congelada", render: row => <div className="w-56"><p>{row.rule} · Máximo: {number(row.maximum)}</p><details><summary>Puntos por opción</summary><ul>{row.options.map(option => <li key={option.value}>{jotformDisplayText(option.value)}: {option.score === null ? "No puntuable" : number(option.score)}</li>)}</ul></details></div> },
      { key: "pre", header: "Pre", render: row => <Base base={row.pre} /> }, { key: "post", header: "Post", render: row => <Base base={row.post} /> },
    ]} /></details></Card></div>
    </Modal>
  </div>;
}
export function CourseResultsPage() {
  const { id } = useParams(); const [result, setResult] = useState<CourseResultsDto | null>(null); const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [refresh, setRefresh] = useState(0); const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false; setResult(null); setError(null);
    const input = { ...(from ? { from } : {}), ...(to ? { to } : {}) }; const parsed = CourseResultsQuerySchema.safeParse(input);
    if (!parsed.success || !id) { setError("Revisa el curso y el rango de fechas"); setLoading(false); return; }
    setLoading(true); const query = new URLSearchParams(input);
    void surveyApi.courseResults(id, `?${query}`).then(data => { if (!cancelled) setResult(data); }).catch(error => { if (!cancelled) setError(error instanceof Error ? error.message : "No se pudieron consultar las bases"); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, from, to, refresh]);
  return <div className="space-y-4"><Label variant="title">Bases y puntuaciones Pre/Post</Label><Link className="text-primary underline" to={id ? `/courses?${new URLSearchParams({ courseId: id })}` : "/courses"}>Volver al curso y sus respuestas</Link><Card><p className="mb-2 text-sm">Filtrar por fecha de aplicación confirmada, incluida en el curso.</p><div className="flex flex-wrap items-end gap-3"><DatePicker label="Aplicación desde" value={from} onChange={setFrom} /><DatePicker label="Aplicación hasta" value={to} onChange={setTo} /><Button variant="secondary" disabled={loading} onClick={() => setRefresh(value => value + 1)}>Actualizar bases</Button></div></Card>{loading && <Skeleton />}{error && <p role="alert">{error}</p>}{result && <CourseResultsView result={result} />}</div>;
}
