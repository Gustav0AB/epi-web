import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { Skeleton } from "@epi/ui";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { courseImpactsGeneralTemplate, type CourseReportPublication, type ReportData } from "@epi/shared";
import { Card, DatePicker, Dropdown, Label } from "@epi/ui";
import { surveyApi, type PublishedReportFilterOptions } from "../surveys/api";
import { ReportPdfDownload } from "./DocumentReportPage";
import { ReportRenderer } from "./components/ReportRenderer";
import { courseReportFilename, safeReportFilename } from "./lib/report-filename";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";

const emptyReport: ReportData = { kpis: {}, series: {}, tables: {}, texts: {} };
const reportPath = (id: string) => id ? `/interactive-reports/${encodeURIComponent(id)}` : "/interactive-reports";

export function InteractiveCourseReportPage() {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const { publicationId } = useParams();
  const navigate = useNavigate();
  const [options, setOptions] = useState<PublishedReportFilterOptions | null>(null);
  const [site, setSite] = useState("");
  const [program, setProgram] = useState("");
  const [school, setSchool] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [publication, setPublication] = useState<CourseReportPublication | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aggregate, setAggregate] = useState<{ key: string; value: Awaited<ReturnType<typeof surveyApi.publishedReportAggregate>> } | null>(null);
  const [aggregateLoading, setAggregateLoading] = useState(false);
  const aggregateKey = JSON.stringify([site, program, from, to]);


  useEffect(() => {
    let cancelled = false;
    void surveyApi.publishedReportFilterOptions()
      .then(data => { if (!cancelled) setOptions(data); })
      .catch(reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : "No se pudieron cargar los filtros"); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPublication(null);
    if (publicationId) void surveyApi.publishedCourseReport(publicationId)
      .then(data => { if (!cancelled) setPublication(data); })
      .catch(reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : "No se pudo cargar el reporte"); });
    return () => { cancelled = true; };
  }, [publicationId]);

  useEffect(() => {
    let cancelled = false;
    setAggregate(null);
    setError(null);
    if (!publicationId && !school && from && to && from <= to) {
      setAggregateLoading(true);
      void surveyApi.publishedReportAggregate({
        from, to, ...(site ? { siteId: site } : {}), ...(program ? { program } : {}),
      }).then(value => { if (!cancelled) setAggregate({ key: aggregateKey, value }); })
        .catch(reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : "No se pudo calcular el reporte"); })
        .finally(() => { if (!cancelled) setAggregateLoading(false); });
    } else setAggregateLoading(false);
    return () => { cancelled = true; };
  }, [aggregateKey, options, publicationId, school]);

  const selected = publication?.id === publicationId ? publication : null;
  const candidates = (options?.publications ?? []).filter(item =>
    (!site || item.siteId === site) &&
    (!program || options?.definitions.find(def => def.id === item.definitionId)?.program === program) &&
    (!(from || to) || item.dates.some(date => (!from || date >= from) && (!to || date <= to)))
  );
  const schools = [...new Set(candidates.map(item => item.school))].sort();
  const filtered = candidates.filter(item => !school || item.school === school);
  const programs = [...new Set((options?.sites ?? []).filter(item => !site || item.id === site).flatMap(item => item.programs))].sort();
  const combined = !publicationId && !school && aggregate?.key === aggregateKey ? aggregate.value : null;
  const baseTemplate = selected?.snapshot.document.template ?? combined?.template ?? courseImpactsGeneralTemplate;
  const years = [...new Set([from.slice(0, 4), to.slice(0, 4)].filter(year => /^\d{4}$/.test(year)))];
  const reportTemplate = combined && combined.courseCount > 1 ? { ...baseTemplate, subtitle: translateScreen("report.season"), title: `${translateScreen("report.seasonTitle")}${years.length ? ` ${years.join("–")}` : ""} - Course Impacts` } : baseTemplate;
  const baseData = selected?.snapshot.document.data ?? combined?.data ?? emptyReport;
  const reportData = selected && !baseData.texts.siteId ? { ...baseData, texts: { ...baseData.texts, siteId: selected.snapshot.result.siteId } } : baseData;
  const resetSelection = () => navigate(reportPath(""), { replace: true });

  return (
    <div className="sge-interactive-reports w-full space-y-5">
      <Label variant="title" as="h1">{translateScreen("nav.reports")}</Label>
      <Card className="sge-filter-panel"><div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(options?.sites.length ?? 0) > 1 && <Dropdown label={translateScreen("reports.site")} value={site} options={[{ value: "", label: translateScreen("courses.screen2") }, ...(options?.sites ?? []).map(item => ({ value: item.id, label: item.name }))]} onChange={value => { setSite(value); setProgram(""); setSchool(""); resetSelection(); }} />}
        <DatePicker label={sgeTranslate("languageAudit.276")} value={from} onChange={value => { setFrom(value); resetSelection(); }} />
        <DatePicker label={translateScreen("surveys.filter.to")} value={to} onChange={value => { setTo(value); resetSelection(); }} />
        <Dropdown label={translateScreen("surveySetup.program")} value={program} options={[{ value: "", label: sgeTranslate("languageAudit.277") }, ...programs.map(value => ({ value, label: value }))]} onChange={value => { setProgram(value); setSchool(""); resetSelection(); }} />
        <Dropdown label={translateScreen("surveyGroups.detectedSchool")} value={school} options={[{ value: "", label: translateScreen("reports.allSchools") }, ...schools.map(value => ({ value, label: value }))]} onChange={value => { setSchool(value); resetSelection(); }} />
        <Dropdown label={sgeTranslate("languageAudit.278")} value={publicationId ?? ""} options={[{ value: "", label: translateScreen("interface.extra8") }, ...filtered.map(item => ({ value: item.id, label: `${item.name} · ${item.school} · v${item.version}` }))]} onChange={id => navigate(reportPath(id), { replace: true })} />
      </div>
        {from && to && from > to && <p role="alert" className="mt-2 text-danger">{sgeTranslate("languageAudit.279")}</p>}
        {aggregateLoading && <Skeleton />}
        {!aggregateLoading && aggregate?.key === aggregateKey && aggregate.value === null && <p className="mt-2 text-sm">{sgeTranslate("languageAudit.280")}</p>}
        {!school && (!!from !== !!to) && <p className="mt-2 text-sm">{sgeTranslate("languageAudit.281")}</p>}
        {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
      </Card>
      <>
        {(selected || combined) && <div className="flex justify-end"><ReportPdfDownload template={reportTemplate} data={reportData} filename={selected ? courseReportFilename(selected.courseDates ?? [], selected.school) : combined?.courseCount === 1 ? courseReportFilename(combined.courseDates, reportTemplate.subtitle ?? "") : safeReportFilename([from, to, translateScreen("report.seasonTitle")].filter(Boolean).join("_"))} appliedFilters={selected ? [{ label: translateScreen("courses.screen34"), value: selected.name }, { label: translateScreen("surveyGroups.detectedSchool"), value: selected.school }] : [{ label: sgeTranslate("languageAudit.276"), value: from }, { label: translateScreen("surveys.filter.to"), value: to }]} /></div>}
        {selected || combined ? <ReportRenderer key={selected?.id ?? aggregateKey} template={reportTemplate} data={reportData} mode="immersive" /> : !aggregateLoading && !error && (publicationId ? <Skeleton /> : aggregate?.key === aggregateKey ? null : <Card><p className="text-center text-sm text-gray-500">{translateScreen("reports.selectFilters")}</p></Card>)}
      </>
    </div>
  );
}
