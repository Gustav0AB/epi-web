import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ReportTabs } from "./ReportTabs";
import { CourseReportContentSchema, type SiteDto, type SurveyDefinitionDto, type SurveyFilterField, type SurveyGroupSearchRow, type ReportData } from "@epi/shared";
import { Button, Card, DatePicker, Dropdown, Label, Pagination, Table } from "@epi/ui";
import { surveyApi } from "../surveys/api";
import { coursePage } from "../surveys/course-selection";
import { surveyFilterOptions } from "../surveys/survey-filter-options";
import { ReportRenderer } from "./components/ReportRenderer";
import { ReportPdfDownload } from "./DocumentReportPage";
import { courseReportFilename, safeReportFilename } from "./lib/report-filename";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";

export function InternalCourseReportPage() {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const location = useLocation(); const navigate = useNavigate(); const imported = useRef(false); const importingFilters = useRef(false);
  const [sites, setSites] = useState<SiteDto[]>([]); const [definitions, setDefinitions] = useState<SurveyDefinitionDto[]>([]);
  const [site, setSite] = useState(""); const [definition, setDefinition] = useState(""); const [status, setStatus] = useState(""); const [school, setSchool] = useState(""); const [courseType, setCourseType] = useState("");
  const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [questionId, setQuestionId] = useState(""); const [answerValue, setAnswerValue] = useState(""); const [fields, setFields] = useState<SurveyFilterField[]>([]);
  const [rows, setRows] = useState<SurveyGroupSearchRow[]>([]); const [selected, setSelected] = useState<string[]>([]); const [page, setPage] = useState(1);
  const [report, setReport] = useState<Awaited<ReturnType<typeof surveyApi.internalCourseReport>> | null>(null); const [texts, setTexts] = useState<ReportData["texts"]>({});
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const available = surveyFilterOptions(definitions.map(item => ({ ...item, isWeighted: item.isWeighted || item.configurationVersion === 4 })), sites, site, definition);
  useEffect(() => { let active = true; void Promise.all([surveyApi.sites(), surveyApi.definitions()]).then(([a,b]) => { if (active) { setSites(a); setDefinitions(b); } }).catch(() => { if (active) setError("No se pudieron cargar los filtros."); }); return () => { active = false; }; }, []);
  useEffect(() => { let active = true; setFields([]); if (definition) void surveyApi.filterFields(definition).then(value => { if (active) setFields(value); }).catch(() => { if (active) setError("No se pudieron cargar los filtros del instrumento."); }); return () => { active = false; }; }, [definition]);
  useEffect(() => { if (importingFilters.current) { importingFilters.current = false; return; } setRows([]); setSelected([]); setReport(null); }, [site, definition, status, from, to, questionId, answerValue]);
  useEffect(() => {
    if (imported.current) return;
    imported.current = true;
    const state = location.state as { courseIds?: unknown; from?: string; to?: string } | null;
    if (!Array.isArray(state?.courseIds) || !state.courseIds.length || state.courseIds.length > 50 || !state.courseIds.every(id => typeof id === "string")) return;
    const ids = [...new Set(state.courseIds as string[])];
    importingFilters.current = !!(state.from || state.to); setSelected(ids); if (state.from) setFrom(state.from); if (state.to) setTo(state.to); setBusy(true); setError(null);
    void surveyApi.internalCourseReport(ids).then(value => { setReport(value); setTexts({}); }).catch(reason => setError(reason instanceof Error ? reason.message : "No se pudo generar el reporte." )).finally(() => setBusy(false));
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);
  const filtered = useMemo(() => rows.filter(row => row.courseId && (row.courseStatus === "REVIEWED" || row.courseStatus === "COMPLETED") && (!school || !row.isOpenPublic && row.school === school) && (!courseType || (courseType === "public" ? row.isOpenPublic : !row.isOpenPublic))), [rows, school, courseType]);
  const paging = coursePage(filtered, page);
  async function search() {
    if (from && to && from > to) { setError("La fecha inicial debe ser anterior a la final."); return; }
    setBusy(true); setError(null); setSelected([]); setReport(null);
    try { const params = new URLSearchParams({ entryType: "courses", ...(site ? { siteId: site } : {}), ...(definition ? { surveyDefinitionId: definition, allInstrumentVersions: "true" } : {}), ...(status ? { reviewStatus: status } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), ...(questionId && answerValue ? { questionId, answerValue } : {}) }); setRows((await surveyApi.groupSearch(`?${params}`)).rows); setPage(1); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudieron consultar los cursos."); }
    finally { setBusy(false); }
  }
  async function generate() { setBusy(true); setError(null); setReport(null); try { setReport(await surveyApi.internalCourseReport(selected)); setTexts({}); } catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo generar el reporte."); } finally { setBusy(false); } }
  const years = [...new Set([from.slice(0, 4), to.slice(0, 4)].filter(year => /^\d{4}$/.test(year)))];
  const reportTemplate = report && selected.length > 1 ? { ...report.template, subtitle: translateScreen("report.season"), title: `${translateScreen("report.seasonTitle")}${years.length ? ` ${years.join("–")}` : ""} - Course Impacts` } : report?.template;
  const data = report ? { ...report.data, texts: { ...report.data.texts, ...texts } } : null;
  return <div className="space-y-5"><ReportTabs /><Label variant="title">{translateScreen("interface.extra10")}</Label><p className="text-sm">{translateScreen("i18nPass.selecciona_cursos_revisados_o_completados_la_54")}</p>
    <Card><fieldset disabled={busy}><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Dropdown label={translateScreen("reports.site")} value={site} options={[{ value: "", label: translateScreen("courses.screen2") }, ...available.sites.map(item => ({ value: item.id, label: item.name }))]} onChange={value => { setSite(value); setDefinition(""); setQuestionId(""); setAnswerValue(""); }} />
      <Dropdown label={translateScreen("surveySetup.instrument")} value={definition} options={[{ value: "", label: translateScreen("courses.screen4") }, ...available.definitions.map(item => ({ value: item.id, label: `${item.title} (v${item.version})` }))]} onChange={value => { setDefinition(value); setQuestionId(""); setAnswerValue(""); }} />
      <Dropdown label={translateScreen("courses.screen8")} value={status} options={[{ value: "", label: translateScreen("i18nPass.revisados_y_completados_55") }, { value: "REVIEWED", label: translateScreen("i18nPass.revisados_56") }, { value: "COMPLETED", label: translateScreen("i18nPass.completados_57") }]} onChange={setStatus} />
      <Dropdown label={translateScreen("courses.screen14")} value={school} options={[{ value: "", label: translateScreen("reports.allSchools") }, ...[...new Set(rows.filter(row => !row.isOpenPublic).map(row => row.school))].sort().map(value => ({ value, label: value }))]} onChange={value => { setSchool(value); setSelected([]); setReport(null); }} />
      <Dropdown label={translateScreen("courses.screen16")} value={courseType} options={[{ value: "", label: translateScreen("reports.all") }, { value: "school", label: translateScreen("courses.screen14") }, { value: "public", label: translateScreen("courses.screen17") }]} onChange={value => { setCourseType(value); setSelected([]); setReport(null); }} />
      <DatePicker label={translateScreen("i18nPass.desde_58")} value={from} onChange={setFrom} /><DatePicker label={translateScreen("surveys.filter.to")} value={to} onChange={setTo} />
      {!!fields.length && <Dropdown label={translateScreen("courses.screen20")} value={questionId} options={[{ value: "", label: translateScreen("reports.all") }, ...fields.map(field => ({ value: field.id, label: field.label }))]} onChange={value => { setQuestionId(value); setAnswerValue(""); }} />}
      {!!questionId && <Dropdown label={translateScreen("courses.screen21")} value={answerValue} options={[{ value: "", label: translateScreen("reports.all") }, ...(fields.find(field => field.id === questionId)?.options ?? [])]} onChange={setAnswerValue} />}
    </div><Button className="mt-4" loading={busy} onClick={() => void search()}>{translateScreen("i18nPass.buscar_cursos_59")}</Button></fieldset></Card>
    {error && <p role="alert" className="text-danger">{error}</p>}
    <Card><h2 className="font-semibold">{translateScreen("i18nPass.cursos_disponibles_60")}</h2>{selected.length > 0 && rows.length === 0 && <p className="my-2 text-sm">{selected.length}{" "}{sgeTranslate("languageAudit.311")}</p>}<Table rows={paging.rows} keyExtractor={row => row.id} emptyText={translateScreen("i18nPass.busca_cursos_para_comenzar_61")} columns={[
      { key: "select", header: translateScreen("interface.extra2"), render: row => <input type="checkbox" aria-label={`Seleccionar ${row.courseName ?? row.school}`} checked={selected.includes(row.courseId!)} disabled={busy || !row.courseId || !selected.includes(row.courseId) && selected.length >= 50} onChange={event => { setSelected(current => event.target.checked ? [...current, row.courseId!] : current.filter(id => id !== row.courseId)); setReport(null); }} /> },
      { key: "courseName", header: translateScreen("courses.screen34") }, { key: "school", header: translateScreen("surveyGroups.detectedSchool") }, { key: "date", header: translateScreen("i18nPass.fecha_8") }, { key: "courseStatus", header: translateScreen("courses.screen8"), render: row => row.courseStatus === "COMPLETED" ? "Completado" : "Revisado" },
    ]} /><Pagination meta={{ page: paging.currentPage, pageSize: 10, total: filtered.length, totalPages: paging.totalPages }} onPageChange={setPage} /><Button loading={busy} disabled={!selected.length} onClick={() => void generate()}>{sgeTranslate("translationFragments.generateReport")}{selected.length}/50)</Button></Card>
    {report && reportTemplate && data && <><Card><h2 className="font-semibold">{translateScreen("i18nPass.resultados_agregados_62")}</h2><Table rows={data.tables.courseAggregates ?? []} keyExtractor={(_, index) => String(index)} columns={[{ key: "name", header: translateScreen("reports.orderCategory") }, { key: "pre", header: "Pre" }, { key: "post", header: "Post" }, { key: "change", header: translateScreen("i18nPass.cambio_relativo_63") }]} /></Card><ReportPdfDownload template={reportTemplate} data={data} filename={report.courses.length === 1 ? courseReportFilename(report.courses[0]!.dates, report.courses[0]!.school) : safeReportFilename([from, to, translateScreen("report.seasonTitle")].filter(Boolean).join("_"))} appliedFilters={report.courses.map(course => ({ label: translateScreen("courses.screen34"), value: course.name }))} notice={translateScreen("screens.60")} /><ReportRenderer template={reportTemplate} data={data} editContent={(key, value) => setTexts(current => ({ ...current, [key]: value }))} editImage={(key, file) => { if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 5 * 1024 * 1024) { setError("Selecciona una imagen JPG o PNG de hasta 5 MB."); return; } const reader = new FileReader(); reader.onload = () => { if (typeof reader.result === "string" && CourseReportContentSchema.safeParse({ [key]: reader.result }).success) setTexts(current => ({ ...current, [key]: reader.result as string })); else setError("La imagen no es válida."); }; reader.onerror = () => setError("No se pudo leer la imagen."); reader.readAsDataURL(file); }} /></>}
  </div>;
}
