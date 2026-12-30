import belizeHeader from "../../../assets/header-icon-belice.svg";
import belizeRecommendation from "../../../assets/satisfactory-icon-belice.svg";
import costaRicaHeader from "../../../assets/header-icon-cr.svg";
import costaRicaRecommendation from "../../../assets/satisfactory-icon-cr.svg";
import galapagosHeader from "../../../assets/header-icon-galapagos.svg";
import galapagosRecommendation from "../../../assets/satisfactory-icon-galapagos.svg";
import yellowstoneHeader from "../../../assets/header-icon-yell.svg";
import yellowstoneRecommendation from "../../../assets/satisfactory-icon-yell.svg";
import epiLogo from "../../../assets/logo.svg";
import epiLogoText from "../../../assets/logo-text.svg";
import mexicoHeader from "../../../assets/header-icon-mexico.svg";
import mexicoRecommendation from "../../../assets/satisfactory-icon-mexico.svg";
import { brandColors } from "../../../config/theme";
import { Button, Card, Table } from "@epi/ui";
import type { Column } from "@epi/ui";
import type { ReportBlock, ReportData, ReportTemplate } from "../templates/types";
import { ChartBlockView, ChartExportButtons } from "./ChartBlockView";
import { formatValue } from "../lib/format";
import { reportCategoryLabel, reportSubcategoryLabel, useReportTranslations } from "../lib/category-translations";
import { useI18n } from "../../../lib/i18n";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useI18n as useSgeStaticI18n } from "../../../lib/i18n";

type ReportRendererProps = {
  template: ReportTemplate;
  data: ReportData;
  editContent?: (key: string, value: string) => void;
  editImage?: (key: string, file: File) => void;
  mode?: "interactive" | "immersive" | "document"; // document: oculta acciones interactivas (export, etc.)
};

const ReportMotionContext = createContext(true);

// Único punto que interpreta el objeto de configuración — tanto la vista
// interactiva como la vista de documento oficial pasan por aquí; solo cambia
// el `mode` (que hoy únicamente controla si se muestran botones de acción).
export function ReportRenderer({ template, data, editContent, editImage, mode = "interactive" }: ReportRendererProps) {
  const { lang, t } = useI18n();
  const locale = lang === "es" ? "es-MX" : "en-US";
  if (template.category === "course-impacts") {
    return <div className={mode === "interactive" ? "mx-auto w-full max-w-[794px]" : mode === "immersive" ? "w-full" : undefined}><CourseImpactReportView template={template} data={data} mode={mode} {...(editContent ? { editContent } : {})} {...(editImage ? { editImage } : {})} noDataText={t("reportRenderer.noData")} /></div>;
  }
  return (
    <div className={mode === "interactive" ? "mx-auto w-full max-w-[794px] space-y-6" : "space-y-6"}>
      {template.blocks.map((block) => (
        <ReportReveal key={block.id} enabled={mode !== "document"}>
          <ReportBlockView block={block} data={data} showExport={mode !== "document"} locale={locale} noDataText={t("reportRenderer.noData")} />
        </ReportReveal>
      ))}
    </div>
  );
}

export function ReportReveal({ children, className = "", enabled = true }: { children: React.ReactNode; className?: string; enabled?: boolean }) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || visible) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return <ReportMotionContext.Provider value={enabled ? visible : true}><div ref={ref} className={`report-reveal ${!enabled || visible ? "is-visible" : ""} ${className}`}>{children}</div></ReportMotionContext.Provider>;
}

function AnimatedNumber({ value, format, locale = "es-MX" }: { value: number; format?: "number" | "percent" | "currency"; locale?: string }) {
  const [current, setCurrent] = useState(0);
  const active = useContext(ReportMotionContext);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const start = performance.now();
    const duration = 950;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      setCurrent(value * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, value]);
  return <span ref={ref}>{formatValue(current, format, locale)}</span>;
}

function EditableReportText({ label, value, onChange, className, singleLine = false, preview }: { label: string; value: string; onChange?: ((value: string) => void) | undefined; className: string; singleLine?: boolean; preview: (value: string) => React.ReactNode }) {
  const { t } = useI18n();
  const [confirmed, setConfirmed] = useState(false);
  if (!onChange) return <>{preview(value)}</>;
  return <div>
    {confirmed ? preview(value) : singleLine
      ? <input aria-label={label} placeholder={`${t("report.impact.add")} ${label.toLowerCase()}`} maxLength={5000} className={`${className} w-full rounded border p-2 text-gray-800`} value={value} onChange={event => onChange(event.target.value)} />
      : <textarea aria-label={label} placeholder={`${t("report.impact.add")} ${label.toLowerCase()}`} maxLength={5000} className={`${className} w-full rounded border p-2 text-gray-800`} value={value} onChange={event => onChange(event.target.value)} />}
    <div className="mt-2 flex justify-end print:hidden"><Button type="button" variant="secondary" size="sm" aria-label={`${confirmed ? t("report.impact.edit") : t("report.impact.confirm")} ${label}`} onClick={() => setConfirmed(!confirmed)}>{confirmed ? t("report.impact.edit") : t("report.impact.confirm")}</Button></div>
  </div>;
}

const ACTIVITY_COLORS = [brandColors.blue, brandColors.lightTurquoise, brandColors.orange, brandColors.purple, brandColors.gold];
const IMPACT_COLORS = [brandColors.orange, brandColors.blue, brandColors.lightGreen, brandColors.purple];
export function impactCategoryRank(name: string) {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/knowledge|conocimiento/.test(normalized)) return 0;
  if (/disposition|disposicion/.test(normalized)) return 1;
  if (/competenc|scientific|cientific|habilidades cientificas/.test(normalized)) return 2;
  if (/socio.?emotional|social.?emotional|socioemocional/.test(normalized)) return 3;
  return 4;
}
export function impactCategoryColor(name: string, index: number) {
  const rank = impactCategoryRank(name);
  return rank < IMPACT_COLORS.length ? IMPACT_COLORS[rank]! : [brandColors.darkTurquoise, brandColors.gold, brandColors.gray][index % 3]!;
}
export function orderedImpactCategories(rows: Record<string, unknown>[]) {
  return rows.map((row, index) => ({ row, index })).sort((a, b) => impactCategoryRank(String(a.row.name ?? "")) - impactCategoryRank(String(b.row.name ?? "")) || a.index - b.index);
}

function CourseImpactReportView({ template, data, mode, noDataText, editContent, editImage }: ReportRendererProps & { noDataText: string }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t, lang } = useI18n();
  const translations = useReportTranslations(data.texts.siteId);
  const categoryLabel = (value: unknown) => reportCategoryLabel(translations, String(value ?? ""), lang);
  const subcategoryLabel = (value: unknown, category?: unknown) => reportSubcategoryLabel(translations, String(value ?? ""), lang, typeof category === "string" ? category : undefined);
  const siteName = (data.texts.siteName ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  const artwork: Record<string, { header: string; recommendation: string }> = {
    mexico: { header: mexicoHeader, recommendation: mexicoRecommendation },
    belice: { header: belizeHeader, recommendation: belizeRecommendation },
    belize: { header: belizeHeader, recommendation: belizeRecommendation },
    "costa rica": { header: costaRicaHeader, recommendation: costaRicaRecommendation },
    galapagos: { header: galapagosHeader, recommendation: galapagosRecommendation },
    yellowstone: { header: yellowstoneHeader, recommendation: yellowstoneRecommendation },
  };
  const siteArtwork = artwork[siteName];
  const title = template.title.replace(/\s*[-–—]\s*Course Impacts?(?:\s*[-–—]\s*(?:Borrador|Draft))?\s*$/i, "");
  const subtitleRaw = template.subtitle ?? "";
  const subtitle = /^(open to the public|abierto al público)$/i.test(subtitleRaw) ? t("translationReview.openPublic") : subtitleRaw;
  const activity = template.blocks.find((block) => block.id === "course-activity-satisfaction");
  const categoryChart = template.blocks.find((block) => block.id === "environmental-literacy");
  const spotlightChart = template.blocks.find((block) => block.id === "spotlight-chart");
  const hero = data.texts.heroPhotoUrl;
  const coursePhoto = data.texts.coursePhotoUrl;
  const categoryRows = data.series.categoryComparison ?? [];
  const orderedCategories = orderedImpactCategories(categoryRows);
  const spotlightRows = (data.series.spotlightRows ?? []).map(row => ({ ...row, name: subcategoryLabel(row.name, row.category) }));
  const courseImpactRows = (data.series.courseImpactRows ?? data.series.spotlightRows ?? []).map(row => ({ ...row, name: subcategoryLabel(row.name, row.category) }));
  const satisfaction = data.kpis.overallSatisfaction;
  const recommendation = data.kpis.recommendation;
  const improvementRaw = data.kpis.overallImprovement;
  const improvement = typeof improvementRaw === "number" && Number.isFinite(improvementRaw) ? Math.max(0, improvementRaw) : improvementRaw;
  const topKnowledge = data.tables.mostImproved?.find(row => typeof row.change === "number" && Number.isFinite(row.change) && row.change >= 0);
  const satisfactionNumber = typeof satisfaction === "number" && Number.isFinite(satisfaction) ? satisfaction : null;
  const indicator = (value: number | string | undefined) => typeof value === "number" && Number.isFinite(value) ? mode === "document" ? formatValue(value, "percent") : <AnimatedNumber value={value} format="percent" /> : typeof value === "string" && value.trim() ? value === "Pendiente" ? t("report.impact.noValue") : value === "No disponible (Pre es cero o faltan datos)" ? t("report.impact.unavailable") : value : noDataText;
  const image = (key: string, label: string, src: string | undefined, className: string) => editImage ? <div><label className={`relative block cursor-pointer ${className}`}>
    {src ? <img src={src} alt={label} className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center bg-slate-100 text-sm text-slate-500">{label} · {t("report.impact.selectImage")}</span>}
    <span className="absolute bottom-2 right-2 rounded bg-white px-2 py-1 text-xs text-gray-800 shadow">{src ? t("report.impact.changeImage") : t("report.impact.uploadImage")}</span>
    <input className="sr-only" type="file" accept="image/png,image/jpeg" aria-label={label} onChange={event => { const file = event.target.files?.[0]; if (file) editImage(key, file); event.target.value = ""; }} />
  </label><p className="mt-1 text-xs text-gray-600 print:hidden">{t(key === "heroPhotoUrl" ? "report.impact.coverPhotoHint" : "report.impact.coursePhotoHint")}</p></div> : src && mode === "immersive" && key === "heroPhotoUrl" ? <div role="img" aria-label={label} className={`${className} report-parallax`} style={{ backgroundImage: `url(${JSON.stringify(src)})` }} /> : src ? <img src={src} alt={label} className={`${className} w-full object-cover`} /> : <div className={`flex items-center justify-center bg-slate-100 text-sm text-slate-500 ${className}`}>{label}</div>;
  const manualText = (key: string, label: string, className: string, fallback = noDataText) => <EditableReportText label={label} value={data.texts[key] ?? ""} onChange={editContent ? value => editContent(key, value) : undefined} className={className} preview={value => <p className={className}>{value || fallback}</p>} />;


  return (
    <div className="overflow-hidden bg-white text-[#242424]">
      <div data-report-page="1"><ReportReveal enabled={mode !== "document"}><section className="text-white">
        <div className="relative overflow-hidden bg-[#75b2c5] px-6 pb-4 pt-4 sm:px-6">{siteArtwork && <img src={siteArtwork.header} alt="" aria-hidden="true" className="pointer-events-none absolute right-0 top-0 h-full w-auto object-contain opacity-60" />}
          <div className="relative flex items-center gap-2" aria-label="Ecology Project International"><img src={epiLogo} alt="" className="h-11 w-auto brightness-0 invert" /><img src={epiLogoText} alt="Ecology Project International" className="h-auto w-40 brightness-0 invert" /></div>
          <h1 className="relative mt-2 text-center font-serif text-2xl font-bold leading-tight text-white sm:text-4xl"><span className="block">{title}</span><span className="block uppercase">- {t("report.impact.coverTitle")} -</span></h1>
        </div>
        {image("heroPhotoUrl", t("report.impact.coverPhoto"), hero, "aspect-[14/5] w-full")}
        <div className="bg-secondary px-4 py-2 text-center text-lg font-medium text-white sm:text-2xl">{subtitle}</div>
      </section></ReportReveal>

      <ReportReveal enabled={mode !== "document"}><section className="grid gap-x-6 gap-y-0 p-5 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] sm:p-8">
        <div className="relative order-1 min-w-0 sm:order-none sm:pr-5"><span aria-hidden="true" className="absolute right-0 top-0 z-0 hidden h-full w-px sm:block" style={{ backgroundColor: brandColors.orange }} />
          <h2 className="text-center text-xl font-bold">{t("report.impact.overallSatisfaction")}</h2>{data.texts.seasonQualityIncomplete && <p className="mt-2 text-center text-xs text-amber-700">{t("report.seasonQualityIncomplete")}</p>}{data.texts.qualityNotice && <p className="text-center text-xs text-amber-700">{t("report.impact.qualityNotice")}</p>}
          <div className="mt-4 flex justify-center">
            <div className="relative h-40 w-40 rounded-full" style={{ background: satisfactionNumber === null ? "#e8eef0" : `conic-gradient(${brandColors.blue} ${Math.max(0, Math.min(100, satisfactionNumber))}%, #e8eef0 0)` }}>
              <div className={data.texts.scientificTopOne !== undefined ? "absolute inset-0 flex items-center justify-center text-2xl font-semibold text-white" : "absolute inset-5 flex items-center justify-center rounded-full bg-white text-2xl font-semibold text-primary"}>{indicator(satisfaction)}</div>
            </div>
          </div>
          {manualText("studentQuote", t("report.impact.testimonial"), "mt-5 min-h-28 whitespace-pre-wrap border-t border-dashed border-secondary pt-4 text-base leading-relaxed text-gray-700")}
        </div>

        <div className="order-3 min-w-0 sm:order-none">
          {activity?.type === "chart" && <ChartBlockView block={{ ...activity, title: t("report.impact.activitySatisfaction"), series: activity.series.map(series => ({ ...series, label: t("report.impact.favorableLegend") })) }} headingClassName="text-xl" data={data.series[activity.dataKey] ?? []} barColors={ACTIVITY_COLORS} showExport={mode !== "document"} />}<p className="mt-3 text-center text-sm text-gray-700">{t("report.impact.activityExplanation")}</p>
        </div>

        <div className="relative order-2 min-w-0 sm:order-none sm:pr-5"><span aria-hidden="true" className="absolute right-0 top-0 z-0 hidden h-full w-px sm:block" style={{ backgroundColor: brandColors.orange }} />
          <div className={`relative z-10 mt-5 h-72 w-full max-w-[410px] overflow-hidden text-center text-white sm:w-[125%] ${siteArtwork ? "" : "rounded-[50%] bg-primary"}`}>
            {siteArtwork && <img src={siteArtwork.recommendation} alt="" aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-auto w-full" />}
            <div className="absolute inset-x-0 top-[17%] flex flex-col items-center px-4">
              <div className="max-w-full break-words text-[clamp(1.5rem,4vw,3rem)] font-light leading-tight">{indicator(recommendation === "Pendiente" ? t("report.impact.noValue") : recommendation)}</div>
              {data.texts.scientificTopOne !== undefined ? <p className="mt-1 w-[45%] text-[11px] font-semibold leading-tight">{t("report.impact.recommendation")}</p> : manualText("recommendationText", "Recomendación", "mt-1 max-w-[45%] whitespace-pre-wrap text-[11px] font-semibold leading-tight", typeof recommendation !== "number" ? noDataText : t("report.impact.recommendation"))}
            </div>
          </div>
        </div>

        <div className="relative order-4 mt-5 min-w-0 border-t border-dashed border-secondary pt-4 sm:order-none">
          <div className="sm:pl-[22%]">
            <h2 className="text-xl font-bold">{t("report.impact.conservation")}</h2>
            {manualText("conservationImpacts", t("report.impact.conservation"), "mt-3 whitespace-pre-wrap text-lg leading-relaxed text-primary")}
          </div>
        </div>
      </section></ReportReveal></div>

      <div data-report-page="2"><ReportReveal enabled={mode !== "document"}><section className="border-t-8 border-secondary">
        <div className="bg-primary px-5 py-3 text-center text-3xl font-light text-primary-contrast sm:text-4xl">{t("report.impact.environmentalLiteracy")}</div>
        <div className="bg-secondary px-4 py-1 text-center text-sm text-primary-contrast">{subtitle}</div>
        <div className="p-5 sm:p-8">
          <p className="text-left text-sm text-gray-600">{t("report.impact.intro")}</p>
          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_160px]"><div className="grid gap-2 sm:grid-cols-4">
            {[t("report.impact.knowledge"), t("report.impact.dispositions"), t("report.impact.competencies"), t("report.impact.social")].map((copy, index) => (
              <div key={copy} className="relative border-2 p-3 text-xs leading-relaxed" style={{ borderColor: IMPACT_COLORS[index] }}>{copy}<span aria-hidden="true" className="absolute left-1/2 top-full hidden h-5 w-px sm:block" style={{ backgroundColor: IMPACT_COLORS[index] }} /></div>
            ))}
          </div><div className="flex flex-col items-center justify-center text-center"><div className="text-4xl font-semibold text-primary sm:text-5xl">{indicator(improvement)}</div><div className="mt-1 text-xs font-bold uppercase text-primary">{data.texts.overallChangeLabel === "Cambio general (categorías comparables)" ? t("report.impact.comparableImprovement") : t("report.impact.overallImprovement")}</div></div></div>
          <div className="mt-5 border-b border-gray-300 pb-4">
            {categoryChart?.type === "chart" && (data.series.categoryContributions?.some(row => Object.entries(row).some(([key, value]) => key !== "name" && typeof value === "number")) ? <ResponsiveContainer width="100%" height={180}><BarChart layout="vertical" data={data.series.categoryContributions.map(row => ({ ...row, name: row.name === "Pre-Course" ? t("report.impact.preCourse") : row.name === "Post-Course" ? t("report.impact.postCourse") : row.name }))} margin={{ left: 8, right: 20 }}><CartesianGrid horizontal={false} stroke="#eceae4" /><XAxis type="number" domain={[0, 100]} /><YAxis type="category" dataKey="name" width={95} /><Tooltip /><Legend itemSorter={null} />{orderedCategories.map(({ row, index }) => <Bar key={`${String(row.name)}-${index}`} dataKey={`category${index}`} name={categoryLabel(row.name)} stackId="categories" fill={impactCategoryColor(String(row.name), index)} isAnimationActive={mode !== "document"} />)}</BarChart></ResponsiveContainer> : <ChartBlockView block={{ ...categoryChart, title: t("report.impact.categoryChart") }} data={data.series[categoryChart.dataKey] ?? categoryRows} showExport={mode !== "document"} />)}
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
            <div>
              <h2 className="mb-3 text-xl font-bold">{t("report.impact.epiCourse")}</h2>
              <ExportableRadar data={courseImpactRows} showExport={mode !== "document"} />
            </div>
            <div>
              {image("coursePhotoUrl", t("report.impact.coursePhoto"), coursePhoto, "aspect-[4/3] w-full")}
              <EditableReportText label={t("report.impact.caption")} value={data.texts.coursePhotoCaption ?? ""} onChange={editContent ? value => editContent("coursePhotoCaption", value) : undefined} className="mt-2 text-sm" singleLine preview={value => value ? <p className="mt-2 text-sm">{value}</p> : null} />
              {topKnowledge && <><h3 className="mt-2 text-center text-xl font-bold">{t("report.impact.mostImproved")}</h3>
              <div className="mt-2 flex justify-between border border-primary px-3 py-2 text-sm"><span>{subcategoryLabel(topKnowledge.name ?? "—", topKnowledge.category)}</span><span>+{formatValue(Number(topKnowledge.change), "percent")}</span></div></>}
            </div>
          </div>
          <div className="mt-6 grid gap-6 border-t border-dashed border-secondary pt-5 lg:grid-cols-2">
            <div>{spotlightChart?.type === "chart" && <ChartBlockView block={{ ...spotlightChart, title: t("report.impact.scientificChart"), series: spotlightChart.series.map(series => ({ ...series, label: series.key === "pre" ? t("report.impact.preCourse") : series.key === "post" ? t("report.impact.postCourse") : series.label })) }} data={spotlightRows} showExport={mode !== "document"} />}</div>
            {data.texts.scientificTopOne !== undefined ? <div><h2 className="text-center text-xl font-bold">{t("report.impact.spotlight")}</h2><p className="mt-3 text-sm leading-relaxed text-gray-700">{t("report.impact.science")}{data.texts.scientificTopOne && <> {t("report.impact.scienceImproved")} <strong className="text-primary">{subcategoryLabel(data.texts.scientificTopOne)}</strong>{data.texts.scientificTopTwo && <> {t("report.impact.and")} <strong className="text-primary">{subcategoryLabel(data.texts.scientificTopTwo)}</strong></>}.</>}</p></div> : <div><EditableReportText label={sgeTranslate("languageAudit.314")} value={data.texts.spotlightText ?? ""} onChange={editContent ? value => editContent("spotlightText", value) : undefined} className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-700" preview={value => <><h2 className="text-center text-lg font-bold">{value.split("\n")[0] || t("report.impact.spotlight")}</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-700">{value.split("\n").slice(1).join("\n") || noDataText}</p></>} /></div>}
          </div>
          <div className="mt-6 flex justify-end"><div className="flex flex-col items-center gap-1" aria-label="Ecology Project International"><img src={epiLogo} alt="" className="h-12 w-auto" /><img src={epiLogoText} alt="Ecology Project International" className="h-auto w-24" /></div></div>
        </div>
      </section></ReportReveal></div>
    </div>
  );
}

function ExportableRadar({ data, showExport }: { data: Record<string, unknown>[]; showExport: boolean }) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setInView(true);
        observer.disconnect();
      }
    }, { threshold: 0.15 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [data.length]);
  if (!data.length) return <p className="my-3 text-sm text-gray-500">{t("reportRenderer.noData")}</p>;
  return (
    <div ref={containerRef}>
      {showExport && <div className="mb-2 flex justify-end"><ChartExportButtons containerRef={containerRef} filename="environmental-literacy-radar" /></div>}
      <div className="h-[330px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data} outerRadius="68%">
            <PolarGrid />
            <PolarAngleAxis dataKey="name" tick={{ fontSize: 9 }} />
            <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 8 }} />
            <Radar name={`${t("report.impact.preCourse")} %`} dataKey="pre" stroke={brandColors.orange} fill={brandColors.orange} fillOpacity={0.12} isAnimationActive={inView} animationBegin={150} animationDuration={900} />
            <Radar name={`${t("report.impact.postCourse")} %`} dataKey="post" stroke={brandColors.blue} fill={brandColors.blue} fillOpacity={0.12} isAnimationActive={inView} animationBegin={150} animationDuration={900} />
            <Legend />
            <Tooltip />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function ReportBlockView({
  block,
  data,
  showExport,
  locale,
  noDataText,
}: {
  block: ReportBlock;
  data: ReportData;
  showExport: boolean;
  locale: string;
  noDataText: string;
}) {
  if (block.type === "text") {
    const content = block.dataKey ? (data.texts[block.dataKey] ?? "") : (block.content ?? "");
    return (
      <Card>
        {block.title && <h3 className="mb-1 text-sm font-semibold text-gray-800">{block.title}</h3>}
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-600">{content || noDataText}</p>
      </Card>
    );
  }

  if (block.type === "image") {
    const src = data.texts[block.dataKey]?.trim();
    const caption = block.captionKey ? data.texts[block.captionKey]?.trim() : "";
    return (
      <Card>
        {block.title && <h3 className="mb-3 text-sm font-semibold text-gray-800">{block.title}</h3>}
        {src ? (
          <img src={src} alt={block.title ?? ""} className="w-full rounded object-cover" style={{ height: block.height ?? 260 }} />
        ) : (
          <div className="flex items-center justify-center rounded border border-dashed border-gray-300 bg-gray-50 text-sm text-gray-400" style={{ height: block.height ?? 260 }}>
            {noDataText}
          </div>
        )}
        {caption && <p className="mt-2 text-xs text-gray-500">{caption}</p>}
      </Card>
    );
  }

  if (block.type === "kpi-group") {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {block.items.map((item) => (
          <Card key={item.key}>
            <p className="text-xs font-medium text-gray-500">{item.label}</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">
              {typeof data.kpis[item.key] === "number" ? <AnimatedNumber value={Number(data.kpis[item.key])} locale={locale} {...(item.format ? { format: item.format } : {})} /> : formatValue(data.kpis[item.key] ?? "—", item.format, locale)}
              {item.unit && <span className="ml-1 text-sm font-normal text-gray-400">{item.unit}</span>}
            </p>
          </Card>
        ))}
      </div>
    );
  }

  if (block.type === "chart") {
    const rows = data.series[block.dataKey] ?? [];
    return (
      <Card>
        <ChartBlockView block={block} data={rows} showExport={showExport} />
      </Card>
    );
  }

  // table
  const rows = data.tables[block.dataKey] ?? [];
  const columns: Column<Record<string, unknown>>[] = block.columns.map((col) => ({
    key: col.key,
    header: col.label,
    ...(col.align ? { align: col.align } : {}),
    render: (row) => {
      const value = row[col.key];
      if (value === undefined || value === null) return "—";
      return col.format === "percent" || col.format === "currency" || col.format === "number"
        ? formatValue(value as number, col.format, locale)
        : String(value);
    },
  }));

  return (
    <Card>
      {block.title && <h3 className="mb-3 text-sm font-semibold text-gray-800">{block.title}</h3>}
      <Table columns={columns} rows={rows} keyExtractor={(_, i) => String(i)} emptyText={noDataText} />
    </Card>
  );
}
