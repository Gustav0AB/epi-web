import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { formatDisplayNumber, roundUpTwo } from "../../shared/format-number";
import { jotformDisplayText } from "./jotform-display";
import { brandColors } from "../../config/theme";
import { buildDonutSegments, donutArcPath, type DonutCategory } from "../../shared/components/hierarchical-donut";
import { exportChartAsPng, exportChartAsSvg } from "../reports/lib/chart-export";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { relativeChange, courseComparableImprovement, courseResultCategories, selectCourseResultCategories, mostImprovedKnowledge, type CourseResultsDto, type PrePostBase } from "@epi/shared";
import { Button, Card, Dropdown, Table } from "@epi/ui";
import type { Column } from "@epi/ui";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";

const number = { format: formatDisplayNumber };
const scorePercent = (base: PrePostBase) => base.valid && base.points !== null && base.applicableMaximum !== null && base.applicableMaximum > 0 ? base.points / base.applicableMaximum * 100 : null;
const palette = [brandColors.orange, brandColors.blue, brandColors.lightGreen, brandColors.purple, brandColors.darkTurquoise];
export function rankedCourseQuestions(result: CourseResultsDto) {
  const rows = result.questions.filter(question => question.definitionId === result.primaryDefinitionId).map(question => {
    const pre = scorePercent(question.pre), post = scorePercent(question.post);
    return { ...question, prePercent: pre, postPercent: post, change: relativeChange(pre, post) };
  }).sort((a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity) || a.text.localeCompare(b.text));
  let previous: number | null = null, rank = 0;
  return rows.map((row, index) => {
    if (row.change !== null && row.change !== previous) rank = index + 1;
    previous = row.change;
    return { ...row, rank: row.change === null ? null : rank };
  });
}


export function orderCourseQuestions(rows: ReturnType<typeof rankedCourseQuestions>, order: string) {
  const grouped = order.startsWith("category");
  const ascending = order.endsWith("asc");
  return [...rows].sort((a, b) => {
    if (grouped) {
      const group = (a.category ?? "").localeCompare(b.category ?? "") || (a.subcategory ?? "").localeCompare(b.subcategory ?? "");
      if (group) return group;
    }
    if (a.change === null) return b.change === null ? a.text.localeCompare(b.text) : 1;
    if (b.change === null) return -1;
    return (ascending ? a.change - b.change : b.change - a.change) || a.text.localeCompare(b.text);
  });
}

export function instrumentIndicatorCategory(category: string | null) {
  const label = (category ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (["competencies", "competencias", "competency", "scientific skills", "scientific competencies", "competencias cientificas", "habilidades cientificas"].includes(label)) return "competencies";
  if (["self efficacy", "autoeficacia", "dispositions", "disposiciones", "dispositions toward the environment", "dispositions towards the environment"].includes(label)) return "self-efficacy-dispositions";
  return null;
}

export function courseIndexDonutCategories(result: CourseResultsDto, moment: "pre" | "post", color: (category: string) => string): DonutCategory[] | null {
  const rows = result.aggregates.filter(row => row.definitionId === result.primaryDefinitionId);
  const index = rows.find(row => row.level === "index");
  const distribution = result.distributions.find(row => row.definitionId === result.primaryDefinitionId);
  if (!index || index.issue || !distribution) return null;
  const rounded = (value: number | null) => value === null ? null : roundUpTwo(value);
  const categories = rows.filter(row => row.level === "category").map(row => ({
    id: row.category!, label: row.category!, color: color(row.category!),
    weight: distribution.categoryWeights?.find(weight => weight.category === row.category)?.weight ?? NaN,
    value: rounded(row[moment]),
    children: rows.filter(child => child.level === "subcategory" && child.category === row.category).map(child => ({
      id: child.subcategory!, label: child.subcategory!,
      weight: distribution.subcategoryWeights?.find(weight => weight.category === row.category && weight.subcategory === child.subcategory)?.weight ?? NaN,
      value: rounded(child[moment]),
    })),
  }));
  try { buildDonutSegments(categories); return categories; }
  catch { return null; }
}

type IndexCategory = { name: string; color: string; weight: number; pre: number | null; post: number | null };

export function indexWeightsDiffer(index: CourseResultsDto["aggregates"][number] | undefined) {
  if (!index || index.pre === null || index.post === null) return false;
  const pre = new Map(index.preEffectiveWeights.map(item => [item.key, item.weight]));
  const post = new Map(index.postEffectiveWeights.map(item => [item.key, item.weight]));
  return [...new Set([...pre.keys(), ...post.keys()])].some(key => Math.abs((pre.get(key) ?? 0) - (post.get(key) ?? 0)) > 0.000001);
}

function CategoryIndexComparison({ rows, index, courseId }: { rows: IndexCategory[]; index: CourseResultsDto["aggregates"][number] | undefined; courseId: string }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const percent = (value: number | null) => value === null ? sgeTranslate("screens.45") : `${number.format(value)}%`;
  const { t: translateScreen } = useScreenTranslations();
  const chartRef = useRef<HTMLDivElement>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const selected = rows.find(row => row.name === selectedName) ?? rows[0];
  const valid = rows.length > 0 && rows.every(row => Number.isFinite(row.weight) && row.weight >= 0 && row.weight <= 100 && [row.pre, row.post].every(value => value === null || (Number.isFinite(value) && value >= 0 && value <= 100))) && Math.abs(rows.reduce((sum, row) => sum + row.weight, 0) - 100) < 0.000001;
  let cursor = 0;
  const segments = valid ? rows.map(row => { const start = cursor; cursor += row.weight * 3.6; return { ...row, start, end: cursor }; }) : [];
  const legend = rows.map(row => ({ ...row, lines: wrapChartLabel(row.name, 48) }));
  const legendHeight = legend.reduce((sum, row) => sum + Math.max(50, row.lines.length * 21 + 25), 0);
  let legendY = 460;
  const svgHeight = 460 + legendHeight + 75;
  const weightWarning = indexWeightsDiffer(index);
  const name = `curso-${courseId}-indice-pre-post`;
  return <Card>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{translateScreen("interface.extra19")}</h2><div className="flex flex-wrap gap-2"><Button variant="secondary" size="sm" disabled={!valid} onClick={() => { if (chartRef.current) exportChartAsPng(chartRef.current, name); }}>{translateScreen("screens.52")}</Button><Button variant="secondary" size="sm" disabled={!valid} onClick={() => { if (chartRef.current) exportChartAsSvg(chartRef.current, name); }}>{translateScreen("interface.extra1")}</Button></div></div>
    <p className="mb-2 text-sm">{translateScreen("results.extra0")}</p>
    <p className="mb-2 text-sm">{translateScreen("interface.extra20")}</p>
    {weightWarning && <p role="status" className="mb-2 rounded bg-amber-50 p-3 text-sm">{translateScreen("results.extra1")}</p>}
    {valid ? <>
      <div ref={chartRef} className="mx-auto w-full max-w-3xl"><svg viewBox={`0 0 800 ${svgHeight}`} width="100%" role="img" aria-label={sgeTranslate("languageAudit.1")} xmlns="http://www.w3.org/2000/svg">
        <rect width="800" height={svgHeight} fill="white" /><text x="400" y="32" textAnchor="middle" fontSize="22" fontWeight="600" fill="#111827">{translateScreen("interface.extra19")}</text>
        <g transform="translate(220 55)">{segments.map(segment => (["pre", "post"] as const).map(moment => {
          const inner = moment === "pre" ? 72 : 118, outer = moment === "pre" ? 108 : 154;
          const value = segment[moment];
          if (segment.end <= segment.start) return null;
          return <g key={`${segment.name}-${moment}`}><title>{segment.name} · {moment === "pre" ? "Pre" : "Post"}: {percent(value)}{" "}{sgeTranslate("languageAudit.2")}{" "}{percent(segment.weight)}</title><path d={donutArcPath(inner, outer, segment.start, segment.end)} fill={segment.color} fillOpacity={value === null ? 0.08 : 0.18} stroke="white" strokeWidth="2" />{value !== null && value > 0 && <path d={donutArcPath(inner, outer, segment.start, segment.start + (segment.end - segment.start) * value / 100)} fill={segment.color} stroke="white" strokeWidth="2" />}</g>;
        }))}<text x="180" y="164" textAnchor="middle" fontSize="17" fill="#374151">Pre {percent(index?.pre ?? null)}</text><text x="180" y="190" textAnchor="middle" fontSize="17" fill="#374151">Post {percent(index?.post ?? null)}</text></g>
        <text x="400" y="425" textAnchor="middle" fontSize="16" fill="#374151">{sgeTranslate("languageAudit.3")}</text>
        {legend.map(row => { const y = legendY; legendY += Math.max(50, row.lines.length * 21 + 25); return <g key={row.name}><rect x="28" y={y - 14} width="14" height="14" fill={row.color} /><text x="52" y={y} fontSize="17" fontWeight="600" fill="#111827">{row.lines.map((line, i) => <tspan key={i} x="52" dy={i ? 21 : 0}>{line}</tspan>)}</text><text x="52" y={y + row.lines.length * 21} fontSize="15" fill="#374151">Pre {percent(row.pre)} · Post {percent(row.post)} · {sgeTranslate("languageAudit.7")} {percent(row.weight)}</text></g>; })}
        <text x="28" y={svgHeight - 40} fontSize="14" fill="#374151">{translateScreen("interface.extra20")}</text>
        {weightWarning && <text x="28" y={svgHeight - 18} fontSize="14" fill="#92400e">{translateScreen("results.extra2")}</text>}
      </svg></div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">{rows.map(row => <button type="button" key={row.name} aria-pressed={selected?.name === row.name} onClick={() => setSelectedName(row.name)} className="rounded border border-gray-200 p-3 text-left focus-visible:outline focus-visible:outline-2"><span style={{ color: row.color }}>●</span> {row.name}</button>)}</div>
      {selected && <div className="mt-3 rounded bg-gray-50 p-3 text-sm" aria-live="polite"><strong>{selected.name}</strong> · Pre {percent(selected.pre)} · Post {percent(selected.post)}{" "}{sgeTranslate("languageAudit.4")}{" "}{percent(selected.weight)}</div>}
    </> : <p>{translateScreen("results.extra3")}</p>}
  </Card>;
}

export function CourseCategorySelector({ available, included, onChange, disabled = false }: { available: string[]; included: string[]; onChange: (categories: string[]) => void; disabled?: boolean }) {
  const { t: translateScreen } = useScreenTranslations();
  return <Card><h2 className="mb-3 font-semibold">{translateScreen("results.extra4")}</h2><div className="flex flex-wrap gap-4">{available.map((category, index) => <label key={category} className="flex items-center gap-2"><input type="checkbox" disabled={disabled} checked={included.includes(category)} onChange={() => onChange(included.includes(category) ? included.filter(item => item !== category) : available.filter(item => included.includes(item) || item === category))} /><span aria-hidden="true" className="h-3 w-3 rounded" style={{ backgroundColor: palette[index % palette.length] }} />{category}</label>)}</div><p className="mt-3 text-sm text-gray-500">{translateScreen("results.extra5")}</p></Card>;
}

export function courseChartRows(rows: CourseResultsDto["aggregates"], level: "category" | "subcategory") {
  return rows.filter(row => row.level === level).map(row => ({ name: level === "subcategory" ? row.subcategory ?? "" : row.category ?? "", category: row.category, pre: row.pre, post: row.post }));
}

export function subcategoryChartRows(rows: CourseResultsDto["aggregates"], category: string) {
  return courseChartRows(rows, "subcategory").filter(row => !category || row.category === category);
}

export function categoryIndexContributions(rows: CourseResultsDto["aggregates"], index: CourseResultsDto["aggregates"][number] | undefined) {
  return (["pre", "post"] as const).map(moment => {
    const weights = moment === "pre" ? index?.preEffectiveWeights : index?.postEffectiveWeights;
    const values = Object.fromEntries(rows.filter(row => row.level === "category" && row.category).map((row, i) => {
      const weight = weights?.find(item => item.key === row.category)?.weight;
      return [`category${i}`, index?.[moment] != null && row[moment] != null && weight !== undefined ? row[moment]! * weight / 100 : null];
    }));
    return { moment: moment === "pre" ? "Pre" : "Post", ...values };
  });
}

export function wrapChartLabel(label: string, limit = 24): string[] {
  const words = label.split(/\s+/).filter(Boolean).flatMap(word => word.match(new RegExp(`.{1,${limit}}`, "g")) ?? []);
  return words.reduce<string[]>((lines, word) => {
    const last = lines.length - 1;
    if (last >= 0 && lines[last]!.length + word.length + 1 <= limit) lines[last] += ` ${word}`;
    else lines.push(word);
    return lines;
  }, []);
}

function ChartLabel({ x, y, payload, textAnchor = "end", fontSize = 12, limit = 24 }: { x: number; y: number; payload: { value: string }; textAnchor?: "start" | "middle" | "end" | "inherit"; fontSize?: number; limit?: number }) {
  const lines = wrapChartLabel(String(payload.value), limit);
  const lineHeight = Math.ceil(fontSize * 1.2);
  return <text x={x} y={y} textAnchor={textAnchor} fill="#4b5563" fontSize={fontSize}>{lines.map((line, index) => <tspan key={index} x={x} dy={index === 0 ? -(lines.length - 1) * lineHeight / 2 : lineHeight}>{line}</tspan>)}</text>;
}

export function radarLabelLayout(names: string[], width: number) {
  const columnWidth = Math.min(220, Math.max(70, width * 0.22));
  const limit = Math.max(8, Math.floor((columnWidth - 18) / 7));
  const lines = names.map(name => wrapChartLabel(name, limit));
  const slot = Math.max(28, ...lines.map(item => item.length * 14 + 6));
  const rightCount = Math.ceil(names.length / 2);
  const leftCount = names.length - rightCount;
  const height = Math.max(460, rightCount * slot + 100);
  return { columnWidth, lines, height, positions: names.map((_, index) => {
    const right = index < rightCount;
    const count = right ? rightCount : leftCount;
    const rank = right ? index : names.length - 1 - index;
    return { right, y: 35 + (rank + 0.5) * (height - 100) / count };
  }) };
}

function SubcategoryRadar({ rows, courseId }: { rows: ReturnType<typeof courseChartRows>; courseId: string }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const percent = (value: number | null) => value === null ? sgeTranslate("screens.45") : `${number.format(value)}%`;
  const { t: translateScreen } = useScreenTranslations();
  const ref = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const exportSize = Math.max(1400, rows.length * 150);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setWidth(element.clientWidth || 900);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const layout = radarLabelLayout(rows.map(row => row.name), width);
  const tick = ({ x, y, index }: { x: string | number; y: string | number; index: number }) => {
    const position = layout.positions[index];
    const lines = layout.lines[index];
    if (!position || !lines) return null;
    const labelX = position.right ? width - layout.columnWidth + 8 : layout.columnWidth - 8;
    const lineEnd = position.right ? labelX - 5 : labelX + 5;
    return <g><line x1={x} y1={y} x2={lineEnd} y2={position.y} stroke="#9ca3af" /><text x={labelX} y={position.y} textAnchor={position.right ? "start" : "end"} fill="#4b5563" fontSize={12}>{lines.map((line, i) => <tspan key={i} x={labelX} dy={i === 0 ? -(lines.length - 1) * 7 + 4 : 14}>{line}</tspan>)}</text></g>;
  };
  return <Card>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{translateScreen("results.extra6")}</h2><div className="flex flex-wrap gap-2"><Button variant="secondary" size="sm" disabled={rows.length < 3 || !rows.some(row => row.pre !== null || row.post !== null)} aria-label={sgeTranslate("languageAudit.5")} onClick={() => { if (exportRef.current) exportChartAsPng(exportRef.current, `curso-${courseId}-perfil-subcategorias`, 2, [{ label: "Pre", color: brandColors.orange }, { label: "Post", color: brandColors.blue }]); }}>{translateScreen("screens.52")}</Button><Button variant="secondary" size="sm" disabled={rows.length < 3 || !rows.some(row => row.pre !== null || row.post !== null)} aria-label={sgeTranslate("languageAudit.6")} onClick={() => { if (exportRef.current) exportChartAsSvg(exportRef.current, `curso-${courseId}-perfil-subcategorias`, [{ label: "Pre", color: brandColors.orange }, { label: "Post", color: brandColors.blue }]); }}>{translateScreen("interface.extra1")}</Button></div></div>
    <div ref={ref} className="w-full min-w-0">{rows.length >= 3 ? <ResponsiveContainer width="100%" height={layout.height}><RadarChart data={rows} margin={{ top: 25, right: layout.columnWidth, bottom: 45, left: layout.columnWidth }}><PolarGrid /><PolarAngleAxis dataKey="name" tick={tick} tickLine={false} /><PolarRadiusAxis domain={[0, 100]} /><Radar name="Pre" dataKey="pre" stroke={brandColors.orange} fill={brandColors.orange} fillOpacity={0.15} /><Radar name="Post" dataKey="post" stroke={brandColors.blue} fill={brandColors.blue} fillOpacity={0.15} /><Legend itemSorter={item => item.value === "Pre" ? 0 : 1} verticalAlign="bottom" align="center" /><Tooltip formatter={value => typeof value === "number" ? percent(value) : value} /></RadarChart></ResponsiveContainer> : <p>{translateScreen("results.extra7")}</p>}</div>
    {rows.length >= 3 && <div aria-hidden="true" style={{ position: "fixed", left: -10000, top: 0, width: exportSize, pointerEvents: "none" }}><div ref={exportRef}><RadarChart width={exportSize} height={exportSize} data={rows} margin={{ top: 110, right: 460, bottom: 110, left: 460 }}><PolarGrid /><PolarAngleAxis dataKey="name" tick={props => <ChartLabel x={Number(props.x)} y={Number(props.y)} payload={{ value: String(props.payload.value) }} textAnchor={props.textAnchor} fontSize={30} />} /><PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 26 }} /><Legend itemSorter={item => item.value === "Pre" ? 0 : 1} verticalAlign="bottom" align="center" wrapperStyle={{ fontSize: 28 }} /><Radar name="Pre" dataKey="pre" stroke={brandColors.orange} fill={brandColors.orange} fillOpacity={0.15} isAnimationActive={false} /><Radar name="Post" dataKey="post" stroke={brandColors.blue} fill={brandColors.blue} fillOpacity={0.15} isAnimationActive={false} /></RadarChart></div></div>}
    <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2">{rows.map(row => <li key={`${row.category}-${row.name}`}>{row.name}: Pre {percent(row.pre)} · Post {percent(row.post)}</li>)}</ul>
  </Card>;
}

export function CourseComparison({ result: source, availableCategories, hideCategorySelector = false, coverage }: { result: CourseResultsDto; availableCategories?: string[] | undefined; hideCategorySelector?: boolean; coverage?: ReactNode }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const change = (value: number | null) => value === null ? sgeTranslate("screens.11") : `${value > 0 ? "+" : ""}${number.format(value)}%`;
  const average = (base: PrePostBase) => base.valid && base.points !== null ? number.format(base.points / base.valid) : sgeTranslate("screens.45");
  const percent = (value: number | null) => value === null ? sgeTranslate("screens.45") : `${number.format(value)}%`;
  const { t: translateScreen } = useScreenTranslations();
  const radarRef = useRef<HTMLDivElement>(null);
  const subcategoryBarsRef = useRef<HTMLDivElement>(null);
  const contributionsRef = useRef<HTMLDivElement>(null);
  const [chartLevel, setChartLevel] = useState<"category" | "subcategory">("category");
  const [chartCategory, setChartCategory] = useState("");
  const [barCategory, setBarCategory] = useState("");
  const [excluded, setExcluded] = useState<string[]>([]);
  const [order, setOrder] = useState("category-desc");
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);
  const [questionOptions, setQuestionOptions] = useState<string[]>([]);
  const [categoryTableFilter, setCategoryTableFilter] = useState("");
  const [questionTableFilter, setQuestionTableFilter] = useState("");
  const allCategories = availableCategories ?? courseResultCategories(source);
  const included = allCategories.filter(category => !excluded.includes(category));
  const result = hideCategorySelector || !excluded.length ? source : included.length
    ? selectCourseResultCategories(source, included)
    : { ...source, questions: [], groups: [], aggregates: [], distributions: [] };
  const aggregate = result.aggregates.filter(row => row.definitionId === result.primaryDefinitionId);
  const selected = (category: string | null) => !excluded.includes(category ?? "");
  const categoryColor = (category: string | null) => palette[Math.max(0, allCategories.indexOf(category ?? "")) % palette.length]!;
  const categories = aggregate.filter(row => row.level !== "index" && selected(row.category))
    .sort((a, b) => (a.category ?? "").localeCompare(b.category ?? "") || Number(b.level === "category") - Number(a.level === "category") || (a.subcategory ?? "").localeCompare(b.subcategory ?? ""));
  const chartCategories = chartLevel === "subcategory" && chartCategory ? categories.filter(row => row.category === chartCategory) : categories;
  const allChartRows = courseChartRows(chartCategories, chartLevel);
  const chart = allChartRows.map(row => ({ ...row, axisLabel: row.name }));
  const index = aggregate.find(row => row.level === "index");
  const improvement = courseComparableImprovement(result);
  const subcategoryBars = subcategoryChartRows(categories, chartLevel === "category" ? barCategory : chartCategory);
  const indexCategoryRows = categories.filter(row => row.level === "category" && row.category);
  const contributions = categoryIndexContributions(indexCategoryRows, index);
  const hasContributions = index?.pre != null || index?.post != null;
  const indexDistribution = result.distributions.find(row => row.definitionId === result.primaryDefinitionId);
  const indexRows = indexCategoryRows.map(row => ({ name: row.category!, color: categoryColor(row.category), weight: indexDistribution?.categoryWeights?.find(weight => weight.category === row.category)?.weight ?? NaN, pre: row.pre, post: row.post }));
  const momentLegend = [{ label: "Pre", color: brandColors.orange }, { label: "Post", color: brandColors.blue }];
  const categoryDataAvailable = chart.some(row => row.pre !== null || row.post !== null);

  const ranked = rankedCourseQuestions(result).filter(row => selected(row.category));
  const questions = orderCourseQuestions(ranked, order);
  const knowledge = mostImprovedKnowledge(result);
  const competencyCategories = aggregate.filter(row => row.level === "category" && instrumentIndicatorCategory(row.category) === "competencies");
  const competency = [...competencyCategories].filter(row => row.change !== null && row.change > 0).sort((a, b) => b.change! - a.change!)[0];
  const impactCategories = aggregate.filter(row => row.level === "category" && instrumentIndicatorCategory(row.category) === "self-efficacy-dispositions");
  type CategoryRow = (typeof categories)[number];
  type QuestionRow = (typeof questions)[number];
  const categoryQuestions = (row: CategoryRow) => result.questions.filter(question => question.definitionId === row.definitionId && question.category === row.category && (row.level === "category" || question.subcategory === row.subcategory));
  const distribution = result.distributions.find(item => item.definitionId === result.primaryDefinitionId);
  const weight = (row: CategoryRow) => row.level === "category"
    ? distribution?.categoryWeights?.find(item => item.category === row.category)?.weight ?? null
    : distribution?.subcategoryWeights?.find(item => item.category === row.category && item.subcategory === row.subcategory)?.weight ?? null;
  const optionalCategory: Column<CategoryRow>[] = [
    { key: "weight", header: sgeTranslate("languageAudit.7"), render: row => percent(weight(row)) },
    { key: "questionMaximum", header: translateScreen("interface.extra21"), render: row => {
      const maxima = [...new Set(categoryQuestions(row).map(question => question.maximum))];
      return maxima.length === 1 && maxima[0] !== null ? maxima[0] : "Varios / pendiente";
    } },
    { key: "maximum", header: sgeTranslate("languageAudit.8"), render: () => "100" },
    { key: "sd", header: sgeTranslate("languageAudit.9"), render: row => {
      const stats = row.standardDeviation;
      if (!stats) return distribution?.standardDeviation === "disabled" ? sgeTranslate("translationAudit.disabledInInstrument") : sgeTranslate("translationAudit.unavailableInVersion");
      return <div className="min-w-52"><p>{stats.method === "sample" ? sgeTranslate("translationAudit.sample") : sgeTranslate("translationAudit.population")}</p>{(["pre", "post"] as const).map(moment => <div key={moment} className="mt-1"><p>{moment === "pre" ? "Pre" : "Post"}: {stats[moment].value === null ? sgeTranslate("screens.11") : number.format(stats[moment].value)} · N {stats[moment].n}</p><p className="text-xs">{translateScreen("results.extra8")} {stats[moment].mean === null ? sgeTranslate("screens.45") : number.format(stats[moment].mean)}</p></div>)}</div>;
    } },
  ];
  const categoryColumns: Column<CategoryRow>[] = [
    { key: "category", header: translateScreen("reports.orderCategory"), render: row => <div className={row.level === "category" ? "font-semibold" : "pl-5"} style={categoryOptions.includes("color") ? { borderLeft: `4px solid ${categoryColor(row.category)}`, paddingLeft: 12 } : undefined}>{row.level === "category" ? row.category : row.subcategory}{row.issue && <p className="text-xs text-danger">{row.issue}</p>}</div> },
    { key: "count", header: sgeTranslate("languageAudit.10"), render: row => categoryQuestions(row).length },
    { key: "mean", header: sgeTranslate("languageAudit.11"), render: row => <div><p>Pre {row.pre === null ? sgeTranslate("screens.45") : number.format(row.pre)}</p><p>Post {row.post === null ? sgeTranslate("screens.45") : number.format(row.post)}</p></div> },
    ...optionalCategory.filter(column => categoryOptions.includes(column.key)),
    { key: "pre", header: "Pre", render: row => row.pre === null ? sgeTranslate("screens.45") : `${number.format(row.pre)} pts (${percent(row.pre)})` },
    { key: "post", header: "Post", render: row => row.post === null ? sgeTranslate("screens.45") : `${number.format(row.post)} pts (${percent(row.post)})` },
    { key: "change", header: translateScreen("reports.change"), render: row => change(row.change) },
  ];
  const questionColumns: Column<QuestionRow>[] = [
    { key: "category", header: translateScreen("reports.orderCategory"), render: row => <div>{row.category ?? "Categoría pendiente"}<p className="text-sm">{row.subcategory ?? "Subcategoría pendiente"}</p></div> },
    { key: "text", header: translateScreen("jotformCatalog.question"), render: row => <p className="w-64 whitespace-normal break-words" title={jotformDisplayText(row.text)}>{jotformDisplayText(row.text)}</p> },
    ...(questionOptions.includes("maximum") ? [{ key: "maximum", header: sgeTranslate("languageAudit.12"), render: (row: QuestionRow) => row.maximum ?? "Pendiente" }] : []),
    { key: "pre", header: sgeTranslate("languageAudit.13"), render: row => `${average(row.pre)} (${percent(row.prePercent)})` },
    { key: "post", header: sgeTranslate("languageAudit.14"), render: row => `${average(row.post)} (${percent(row.postPercent)})` },
    { key: "change", header: translateScreen("reports.change"), render: row => change(row.change) },
    ...(questionOptions.includes("rank") ? [{ key: "rank", header: sgeTranslate("languageAudit.15"), render: (row: QuestionRow) => row.rank ?? "—" }] : []),
  ];
  function toggle(value: string, current: string[], set: (value: string[]) => void) {
    set(current.includes(value) ? current.filter(item => item !== value) : [...current, value]);
  }
  const subcategories = categories.filter(row => row.level === "subcategory" && row.change !== null);
  const greatest = [...subcategories].filter(row => row.change! > 0).sort((a, b) => b.change! - a.change! || (a.subcategory ?? "").localeCompare(b.subcategory ?? "")).slice(0, 3);
  const declines = [...subcategories].filter(row => row.change! < 0).sort((a, b) => a.change! - b.change! || (a.subcategory ?? "").localeCompare(b.subcategory ?? "")).slice(0, 3);
  const topColumns: Column<CategoryRow>[] = [
    { key: "area", header: translateScreen("scoring.table.subcategory"), render: row => <div>{row.subcategory}<p className="text-xs">{row.category}</p></div> },
    { key: "change", header: translateScreen("reports.change"), render: row => change(row.change) },
  ];

  return <div className="space-y-4">
    <div className="grid gap-3 lg:grid-cols-3">
      <Card><h2 className="font-semibold">{translateScreen("reports.overallImprovement")}</h2><p>{change(improvement.change)}</p>{improvement.excluded.length > 0 && <p className="text-sm">{translateScreen("results.extra9")} {improvement.included.join(", ") || sgeTranslate("translationAudit.none")}{sgeTranslate("languageAudit.16")}{" "}{improvement.excluded.join(", ")}.</p>}</Card>
      <Card><h2 className="font-semibold">{sgeTranslate("languageAudit.17")}</h2><p>{knowledge.map(row => `${row.subcategory}: ${change(row.change)}`).join(", ") || sgeTranslate("translationAudit.noPositiveImprovement")}</p></Card>
      {competencyCategories.length > 0 && <Card><h2 className="font-semibold">{sgeTranslate("languageAudit.18")}</h2><p>{competency ? `${competency.category}: ${change(competency.change)}` : competencyCategories.some(row => row.change !== null) ? sgeTranslate("translationAudit.noPositiveImprovement") : sgeTranslate("translationAudit.noComparableData")}</p></Card>}
    </div>
    <p className="text-sm text-gray-600">{translateScreen("results.extra10")}</p>
    {!hideCategorySelector && <CourseCategorySelector available={allCategories} included={allCategories.filter(category => selected(category))} onChange={included => setExcluded(allCategories.filter(category => !included.includes(category)))} />}
    {result.demographics && <div className="grid gap-3 sm:grid-cols-2"><Card><h2 className="font-semibold">{Math.max(result.demographics.pre.men, result.demographics.post.men)} {translateScreen("courses.menCount")}</h2><p>Pre: {result.demographics.pre.men} · Post: {result.demographics.post.men}</p></Card><Card><h2 className="font-semibold">{Math.max(result.demographics.pre.women, result.demographics.post.women)} {translateScreen("courses.womenCount")}</h2><p>Pre: {result.demographics.pre.women} · Post: {result.demographics.post.women}</p></Card></div>}
    {coverage}
    <Card><h2 className="font-semibold">{translateScreen("results.extra11")}</h2><div className="mt-4"><Dropdown label={sgeTranslate("languageAudit.19")} value={categoryTableFilter} options={[{ value: "", label: translateScreen("reports.allCategories") }, ...allCategories.map(category => ({ value: category, label: category }))]} onChange={setCategoryTableFilter} /><fieldset className="mb-4 flex flex-wrap gap-4"><legend className="mb-2 text-sm">{sgeTranslate("languageAudit.20")}</legend>{[["weight", "Peso"], ["questionMaximum", "Máximo por pregunta"], ["maximum", "Máximo normalizado"], ["sd", "Desviación estándar"], ["color", "Mostrar por color"]].map(([key, label]) => <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={categoryOptions.includes(key!)} onChange={() => toggle(key!, categoryOptions, setCategoryOptions)} />{label}</label>)}</fieldset>{categoryOptions.includes("sd") && <p className="mb-3 text-sm">{translateScreen("results.extra12")}</p>}<Table rows={categories.filter(row => !categoryTableFilter || row.category === categoryTableFilter)} keyExtractor={row => JSON.stringify([row.definitionId, row.category, row.subcategory])} columns={categoryColumns} pageSize={10} /></div></Card>
    <Card><h2 className="font-semibold">{translateScreen("results.extra13")}</h2><div className="mt-4"><Dropdown label={translateScreen("interface.extra22")} value={questionTableFilter} options={[{ value: "", label: translateScreen("reports.allCategories") }, ...allCategories.map(category => ({ value: category, label: category }))]} onChange={setQuestionTableFilter} /><div className="mb-4 flex flex-wrap items-end gap-4"><Dropdown label={sgeTranslate("languageAudit.21")} value={order} onChange={setOrder} options={[{ value: "category-desc", label: sgeTranslate("languageAudit.22") }, { value: "category-asc", label: sgeTranslate("languageAudit.23") }, { value: "global-asc", label: sgeTranslate("languageAudit.24") }, { value: "global-desc", label: sgeTranslate("languageAudit.25") }]} />{[["maximum", "Máximo"], ["rank", "Rank global"]].map(([key, label]) => <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={questionOptions.includes(key!)} onChange={() => toggle(key!, questionOptions, setQuestionOptions)} />{label}</label>)}</div><p className="mb-3 text-sm">{translateScreen("results.extra14")}</p><Table rows={questions.filter(row => !questionTableFilter || row.category === questionTableFilter)} keyExtractor={row => row.id} columns={questionColumns} pageSize={10} /></div></Card>
    <section><h2 className="font-semibold">{translateScreen("results.extra15")}</h2><div className="mt-3"><Dropdown label={sgeTranslate("languageAudit.26")} value={chartLevel} options={[{ value: "category", label: translateScreen("surveySetup.weightCategory") }, { value: "subcategory", label: translateScreen("scoring.table.subcategory") }]} onChange={value => { if (value === "category" || value === "subcategory") { setChartLevel(value); } }} /></div>{chartLevel === "subcategory" && <Dropdown label={sgeTranslate("languageAudit.27")} value={chartCategory} options={[{ value: "", label: translateScreen("reports.allCategories") }, ...allCategories.map(value => ({ value, label: value }))]} onChange={setChartCategory} />}<div className="mt-3 grid grid-cols-1 gap-4">

      {chartLevel === "subcategory" ? <SubcategoryRadar rows={chart} courseId={result.courseId} /> : <Card><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{translateScreen("results.extra16")}</h2><Button variant="secondary" size="sm" disabled={chart.length < 3 || !categoryDataAvailable} aria-label={sgeTranslate("languageAudit.28")} onClick={() => { if (radarRef.current) exportChartAsPng(radarRef.current, `curso-${result.courseId}-perfil-pre-post`, 2, momentLegend); }}>{translateScreen("screens.52")}</Button><Button variant="secondary" size="sm" disabled={chart.length < 3 || !categoryDataAvailable} aria-label={sgeTranslate("languageAudit.29")} onClick={() => { if (radarRef.current) exportChartAsSvg(radarRef.current, `curso-${result.courseId}-perfil-pre-post`, momentLegend); }}>{translateScreen("interface.extra1")}</Button></div><div ref={radarRef}>{chart.length >= 3 ? <ResponsiveContainer width="100%" height={300}><RadarChart data={chart}><PolarGrid /><PolarAngleAxis dataKey="axisLabel" /><PolarRadiusAxis domain={[0, 100]} /><Radar name="Pre" dataKey="pre" stroke={brandColors.orange} fill={brandColors.orange} fillOpacity={0.15} /><Radar name="Post" dataKey="post" stroke={brandColors.blue} fill={brandColors.blue} fillOpacity={0.15} /><Legend itemSorter={item => item.value === "Pre" ? 0 : 1} verticalAlign="bottom" align="center" /><Tooltip formatter={value => typeof value === "number" ? percent(value) : value} /></RadarChart></ResponsiveContainer> : <p>{translateScreen("results.extra17")}</p>}</div></Card>}
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{translateScreen("results.extra18")}</h2><Button variant="secondary" size="sm" disabled={!subcategoryBars.some(row => row.pre !== null || row.post !== null)} onClick={() => { if (subcategoryBarsRef.current) exportChartAsPng(subcategoryBarsRef.current, `curso-${result.courseId}-subcategorias-pre-post`, 2, momentLegend); }}>{translateScreen("screens.52")}</Button><Button variant="secondary" size="sm" disabled={!subcategoryBars.some(row => row.pre !== null || row.post !== null)} aria-label={sgeTranslate("languageAudit.29")} onClick={() => { if (subcategoryBarsRef.current) exportChartAsSvg(subcategoryBarsRef.current, `curso-${result.courseId}-subcategorias-pre-post`, momentLegend); }}>{translateScreen("interface.extra1")}</Button></div>
        {chartLevel === "category" && <Dropdown label={sgeTranslate("languageAudit.30")} value={barCategory} options={[{ value: "", label: translateScreen("reports.allCategories") }, ...allCategories.map(value => ({ value, label: value }))]} onChange={setBarCategory} />}
        <div className="overflow-x-auto"><div ref={subcategoryBarsRef} style={{ minWidth: Math.max(800, subcategoryBars.length * 170) }}>{subcategoryBars.length ? <ResponsiveContainer width="100%" height={400}><BarChart data={subcategoryBars} margin={{ top: 20, right: 30, bottom: 65, left: 5 }}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" interval={0} tick={props => <ChartLabel x={Number(props.x)} y={Number(props.y)} payload={{ value: String(props.payload.value) }} textAnchor="middle" limit={16} />} tickMargin={25} /><YAxis domain={[0, 100]} tickFormatter={value => `${value}%`} /><Tooltip formatter={value => typeof value === "number" ? percent(value) : value} /><Legend verticalAlign="top" /><Bar dataKey="pre" name="Pre" fill={brandColors.orange} /><Bar dataKey="post" name="Post" fill={brandColors.blue} /></BarChart></ResponsiveContainer> : <p>{translateScreen("results.extra19")}</p>}</div></div>
      </Card>
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{translateScreen("results.extra20")}</h2><Button variant="secondary" size="sm" disabled={!hasContributions} onClick={() => { if (contributionsRef.current) exportChartAsPng(contributionsRef.current, `curso-${result.courseId}-aporte-categorias`, 2, indexCategoryRows.map(row => ({ label: row.category!, color: categoryColor(row.category) }))); }}>{translateScreen("screens.52")}</Button><Button variant="secondary" size="sm" disabled={!hasContributions} aria-label={sgeTranslate("languageAudit.29")} onClick={() => { if (contributionsRef.current) exportChartAsSvg(contributionsRef.current, `curso-${result.courseId}-aporte-categorias`, indexCategoryRows.map(row => ({ label: row.category!, color: categoryColor(row.category) }))); }}>{translateScreen("interface.extra1")}</Button></div>
        <p className="mb-3 text-sm text-gray-600">{translateScreen("results.extra21")}</p>
        <div ref={contributionsRef}>{hasContributions ? <ResponsiveContainer width="100%" height={260}><BarChart data={contributions} layout="vertical" margin={{ top: 10, right: 30, bottom: 5, left: 10 }}><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" domain={[0, 100]} tickFormatter={value => `${value}%`} /><YAxis type="category" dataKey="moment" width={50} /><Tooltip formatter={value => typeof value === "number" ? `${number.format(value)} ${sgeTranslate("translationAudit.points")}` : sgeTranslate("screens.45")} /><Legend />{indexCategoryRows.map((row, i) => <Bar key={row.category} dataKey={`category${i}`} name={row.category!} stackId="index" fill={categoryColor(row.category)} />)}</BarChart></ResponsiveContainer> : <p>{translateScreen("results.extra22")}</p>}</div>
      </Card>
      <CategoryIndexComparison rows={indexRows} index={index} courseId={result.courseId} />
    </div></section>
    <div className="grid gap-4 xl:grid-cols-3">
      <Card><h2 className="mb-3 font-semibold">{sgeTranslate("languageAudit.34")}</h2><p className="mb-3 text-sm">{translateScreen("results.extra23")}</p><Table rows={greatest} keyExtractor={row => JSON.stringify([row.category, row.subcategory])} columns={topColumns} emptyText={sgeTranslate("languageAudit.31")} /></Card>
      <Card><h2 className="mb-3 font-semibold">{sgeTranslate("languageAudit.35")}</h2><p className="mb-3 text-sm">{translateScreen("results.extra24")}</p><Table rows={declines} keyExtractor={row => JSON.stringify([row.category, row.subcategory])} columns={topColumns} emptyText={sgeTranslate("languageAudit.32")} /></Card>
      {impactCategories.length > 0 && <Card><h2 className="mb-3 font-semibold">{impactCategories.map(row => row.category).join(" / ")}</h2><Table rows={impactCategories.filter(row => selected(row.category))} keyExtractor={row => row.category!} columns={[
        { key: "category", header: translateScreen("surveySetup.weightCategory") },
        { key: "pre", header: "Pre", render: row => percent(row.pre) },
        { key: "post", header: "Post", render: row => percent(row.post) },
        { key: "change", header: translateScreen("reports.change"), render: row => change(row.change) },
      ]} emptyText={sgeTranslate("languageAudit.33")} /></Card>}
    </div>
  </div>;
}
