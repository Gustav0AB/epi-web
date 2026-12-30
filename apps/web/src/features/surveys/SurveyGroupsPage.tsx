import { CourseMergeModal } from "./CourseMergeModal";
import { useI18n } from "../../lib/i18n";
import { coursePage, courseSelectionError, reportableCourseIds, INTERNAL_REPORT_COURSE_LIMIT } from "./course-selection";
import { CourseSelectionReview } from "./CourseSelectionReview";
import { CourseBatchReviewModal } from "./CourseBatchReviewModal";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { SiteDto, SurveyDefinitionDto, SurveyFilterField, SurveyGroupSearchRow } from "@epi/shared";
import { Badge, Button, Card, DatePicker, Dropdown, Label, Pagination, Table } from "@epi/ui";
import { useAuthStore } from "../../store/auth.store";
import { surveyApi } from "./api";
import { courseInstrumentDefinitions, currentYearRange, surveyFilterOptions } from "./survey-filter-options";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";

export function SurveyGroupsPage() {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [reportIds, setReportIds] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [grouping, setGrouping] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [batchGroups, setBatchGroups] = useState<SurveyGroupSearchRow[] | null>(null);
  const [page, setPage] = useState(1);
  const [mergeGroups, setMergeGroups] = useState<SurveyGroupSearchRow[] | null>(null);
  const [reviewGroups, setReviewGroups] = useState<SurveyGroupSearchRow[] | null>(null);
  const initial = useMemo(currentYearRange, []);
  const user = useAuthStore(state => state.currentUser);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [entryType, setEntryType] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");
  const [school, setSchool] = useState("");
  const [courseType, setCourseType] = useState("");
  const [siteId, setSiteId] = useState("");
  const [definitionId, setDefinitionId] = useState("");
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [definitions, setDefinitions] = useState<SurveyDefinitionDto[]>([]);
  const [fields, setFields] = useState<SurveyFilterField[]>([]);
  const [questionId, setQuestionId] = useState("");
  const [answerValue, setAnswerValue] = useState("");
  const [rows, setRows] = useState<SurveyGroupSearchRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const accessibleSites = user?.role === "system_admin" ? sites : sites.filter(site => user?.siteIds.includes(site.id));
  const available = surveyFilterOptions(courseInstrumentDefinitions(definitions).filter(definition => accessibleSites.some(site => site.id === definition.siteId)).map(definition => ({ ...definition, isWeighted: definition.isWeighted || definition.configurationVersion === 4 })), accessibleSites, siteId, definitionId);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([surveyApi.sites(), surveyApi.definitions()]).then(([sites, definitions]) => {
      if (!cancelled) { setSites(sites); setDefinitions(definitions); }
    }).catch(error => { if (!cancelled) setError(error instanceof Error ? error.message : "No se pudieron cargar los filtros"); });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    let cancelled = false;
    setFields([]); setFilterError(null);
    if (definitionId) void surveyApi.filterFields(definitionId).then(fields => {
      if (!cancelled) setFields(fields);
    }).catch(error => { if (!cancelled) setFilterError(error instanceof Error ? error.message : "No se pudieron cargar los filtros del instrumento"); });
    return () => { cancelled = true; };
  }, [definitionId]);
  useEffect(() => {
    let cancelled = false;
    setError(null); setRows([]);
    if (from && to && from > to) { setError("La fecha desde debe ser anterior o igual a la fecha hasta"); return; }
    const query = new URLSearchParams({
      ...(entryType ? { entryType } : {}), ...(reviewStatus ? { reviewStatus } : {}),
      ...(siteId ? { siteId } : {}), ...(definitionId ? { surveyDefinitionId: definitionId, allInstrumentVersions: "true" } : {}),
      ...(from ? { from } : {}), ...(to ? { to } : {}),
      ...(questionId && answerValue ? { questionId, answerValue } : {}),
    });
    setLoading(true);
    void surveyApi.groupSearch(`?${query}`).then(result => {
      if (!cancelled) { setRows(result.rows); setBatchIds(ids => ids.filter(id => result.rows.some(row => row.id === id))); setSelectedIds(ids => ids.filter(id => result.rows.some(row => row.id === id))); setReportIds(ids => ids.filter(id => reportableCourseIds(result.rows).includes(id))); }
    }).catch(error => { if (!cancelled) setError(error instanceof Error ? error.message : "No se pudieron cargar los cursos"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [siteId, definitionId, from, to, questionId, answerValue, entryType, reviewStatus, refresh]);

  function clear() {
    setSchool(""); setCourseType(""); setEntryType(""); setReviewStatus(""); setSiteId(""); setDefinitionId(""); setQuestionId(""); setAnswerValue(""); setFrom(""); setTo("");
  }
  useEffect(() => { const main = document.querySelector<HTMLElement>(".sge-main"); if (main) main.scrollTop = 0; }, [reviewGroups]);

  const visibleRows = useMemo(() => rows.filter(row => (!school || !row.isOpenPublic && row.school === school) && (!courseType || (courseType === "public" ? row.isOpenPublic : !row.isOpenPublic))), [rows, school, courseType]);
  const { currentPage, totalPages, rows: pageRows } = coursePage(visibleRows, page);
  const selectedRows = visibleRows.filter(row => selectedIds.includes(row.id));
  const selectionError = grouping ? null : courseSelectionError(selectedRows);
  const batchRows = visibleRows.filter(row => batchIds.includes(row.id) && (!row.courseId || row.courseStatus === "DRAFT"));
  const reportableIds = reportableCourseIds(visibleRows);
  const selectedReportIds = reportIds.filter(id => reportableIds.includes(id));
  const allReportSelected = reportableIds.length > 0 && reportableIds.every(id => selectedReportIds.includes(id));
  const schoolOptions = [...new Set(rows.filter(row => !row.isOpenPublic).map(row => row.school))].sort((a, b) => a.localeCompare(b));
  if (reviewGroups) return <CourseSelectionReview groups={reviewGroups} sites={sites} onBack={() => { setReviewGroups(null); setGrouping(false); setSelectedIds([]); setRefresh(value => value + 1); }} />;
  return <div className="sge-courses space-y-6">
    <Label variant="title" as="h1">{t("courses.screen0")}</Label>
    <Card className="sge-filter-panel"><div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      <Dropdown label={t("courses.screen1")} value={siteId} options={[{ value: "", label: t("courses.screen2") }, ...available.sites.map(site => ({ value: site.id, label: site.name }))]} onChange={value => { setSiteId(value); setDefinitionId(""); setQuestionId(""); setAnswerValue(""); }} />
      <Dropdown label={t("courses.screen3")} value={definitionId} options={[{ value: "", label: t("courses.screen4") }, ...available.definitions.map(definition => ({ value: definition.id, label: `${definition.title} (v${definition.version})` }))]} onChange={value => { setDefinitionId(value); setQuestionId(""); setAnswerValue(""); }} />
      <Dropdown label={t("courses.screen5")} value={entryType} options={[{ value: "", label: t("courses.screen6") }, { value: "courses", label: t("courses.screen0") }, { value: "individual", label: t("courses.screen7") }]} onChange={setEntryType} />
      <Dropdown label={t("courses.screen8")} value={reviewStatus} options={[{ value: "", label: t("courses.screen9") }, { value: "PENDING", label: t("courses.screen10") }, { value: "REVIEWED", label: t("courses.screen11") }, { value: "COMPLETED", label: t("courses.screen12") }, { value: "ERROR", label: t("courses.screen13") }]} onChange={setReviewStatus} />
      <Dropdown label={t("courses.screen14")} value={school} options={[{ value: "", label: t("courses.screen15") }, ...schoolOptions.map(value => ({ value, label: value }))]} onChange={value => { setSchool(value); setSelectedIds([]); }} />
      <Dropdown label={t("courses.screen16")} value={courseType} options={[{ value: "", label: t("courses.screen9") }, { value: "school", label: t("courses.screen14") }, { value: "public", label: t("courses.screen17") }]} onChange={value => { setCourseType(value); setSelectedIds([]); }} />
      <DatePicker label={t("courses.screen18")} value={from} onChange={setFrom} />
      <DatePicker label={t("courses.screen19")} value={to} onChange={setTo} />
      {fields.length > 0 && <Dropdown label={t("courses.screen20")} value={questionId} options={[{ value: "", label: t("courses.screen9") }, ...fields.map(field => ({ value: field.id, label: field.label }))]} onChange={value => { setQuestionId(value); setAnswerValue(""); }} />}
      {questionId && <Dropdown label={t("courses.screen21")} value={answerValue} options={[{ value: "", label: t("courses.screen9") }, ...(fields.find(field => field.id === questionId)?.options ?? [])]} onChange={setAnswerValue} />}
    </div><div className="mt-4 flex gap-2"><Button loading={loading} onClick={() => setRefresh(value => value + 1)}>{t("courses.screen22")}</Button><Button variant="ghost" onClick={clear}>{t("courses.screen23")}</Button></div></Card>
    {(error || filterError) && <p role="alert" className="text-danger">{error || filterError}</p>}
    <div className="flex flex-wrap items-center gap-2">{batchMode ? <><Button disabled={loading || !batchRows.length} onClick={() => setBatchGroups(batchRows)}>{lang === "en" ? "Review selected courses" : "Revisar cursos seleccionados"} ({batchRows.length})</Button><Button variant="secondary" onClick={() => { setBatchMode(false); setBatchIds([]); }}>{lang === "en" ? "Cancel" : "Cancelar"}</Button></> : grouping ? <><Button disabled={loading || !selectedRows.length || !!selectionError || (selectedRows.length < 2 && selectedRows.some(row => row.courseId && row.courseStatus !== "DRAFT"))} onClick={() => { if (selectedRows.some(row => row.courseId && row.courseStatus !== "DRAFT")) setMergeGroups(selectedRows); else setReviewGroups(selectedRows); }}>{t("courses.confirmGrouping")} ({selectedRows.length})</Button><Button variant="secondary" onClick={() => { setGrouping(false); setSelectedIds([]); }}>{t("courses.cancelGrouping")}</Button></> : <><Button onClick={() => { setSelectedIds([]); setGrouping(true); }}>{t("courses.groupResponses")}</Button><Button variant="secondary" onClick={() => { setBatchIds([]); setBatchMode(true); }}>{lang === "en" ? "Complete courses" : "Completar cursos"}</Button><Button disabled={!selectedRows.length || !!selectionError} onClick={() => { setReviewGroups(selectedRows); }}>{t("i18nPass.consultSelection")} ({selectedRows.length})</Button></>}<Button variant="secondary" disabled={loading || !reportableIds.length || (!allReportSelected && reportableIds.length > INTERNAL_REPORT_COURSE_LIMIT)} onClick={() => setReportIds(allReportSelected ? [] : reportableIds)}>{allReportSelected ? t("courses.screen38") : t("courses.screen39")}</Button><Button disabled={loading || !selectedReportIds.length} onClick={() => navigate("/reports/internal", { state: { courseIds: selectedReportIds, from, to } })}>{t("i18nPass.createReport")} ({selectedReportIds.length}/{INTERNAL_REPORT_COURSE_LIMIT})</Button></div>
    <p className="text-sm">{sgeTranslate("languageAudit.312")}{reportableIds.length > INTERNAL_REPORT_COURSE_LIMIT && " Hay más de 50 cursos: selecciona hasta 50 o acota los filtros."}</p>
    {mergeGroups && <CourseMergeModal groups={mergeGroups} onClose={() => setMergeGroups(null)} onDone={() => { setMergeGroups(null); setGrouping(false); setSelectedIds([]); setRefresh(value => value + 1); }} />}
    {selectionError && <p role="alert" className="text-danger">{selectionError}</p>}
    <Table rows={pageRows} keyExtractor={row => row.id} loading={loading} columns={[
      { key: "select", header: t("courses.screen27"), render: row => batchMode ? <input type="checkbox" aria-label={`${lang === "en" ? "Select course" : "Seleccionar curso"} ${row.school} ${row.date}`} disabled={!!row.courseId && row.courseStatus !== "DRAFT"} checked={batchIds.includes(row.id)} onChange={event => setBatchIds(previous => event.target.checked ? [...previous, row.id] : previous.filter(id => id !== row.id))} /> : grouping ? <input type="checkbox" aria-label={`Seleccionar ${row.school} del ${row.date}`} checked={selectedIds.includes(row.id)} onChange={event => setSelectedIds(previous => event.target.checked ? [...previous, row.id] : previous.filter(id => id !== row.id))} /> : row.courseId ? <Button size="sm" variant="ghost" onClick={() => { setReviewGroups([row]); }}>{t("courses.screen28")}</Button> : <input type="checkbox" aria-label={`Seleccionar ${row.school} del ${row.date}`} checked={selectedIds.includes(row.id)} onChange={event => setSelectedIds(previous => event.target.checked ? [...previous, row.id] : previous.filter(id => id !== row.id))} /> },
      { key: "report", header: t("courses.screen29"), render: row => row.courseId && (row.courseStatus === "REVIEWED" || row.courseStatus === "COMPLETED") ? <input type="checkbox" aria-label={`Seleccionar para reporte ${row.courseName ?? row.school} del ${row.date}`} checked={selectedReportIds.includes(row.courseId)} disabled={loading || !selectedReportIds.includes(row.courseId) && selectedReportIds.length >= INTERNAL_REPORT_COURSE_LIMIT} onChange={event => { const id = row.courseId!; setReportIds(current => event.target.checked ? [...new Set([...current, id])] : current.filter(item => item !== id)); }} /> : "—" },
      { key: "type", header: t("courses.screen30"), render: row => row.courseId ? t("courses.screen34") : t("courses.screen7") },
      { key: "school", header: t("courses.screen31"), render: row => <p className="max-w-md whitespace-normal">{row.school}</p> },
      { key: "date", header: t("courses.screen32"), render: row => (row.dates ?? [row.date]).map(date => new Date(`${date}T00:00:00`).toLocaleDateString()).join(", ") },
      { key: "students", header: t("courses.screen33"), align: "right", render: row => Math.max(row.preCount, row.postCount) },
      { key: "preCount", header: "Pre", align: "right" },
      { key: "postCount", header: "Post", align: "right" },
      { key: "status", header: t("courses.screen8"), render: row => row.courseStatus && row.courseStatus !== "DRAFT" ? <Badge color="green">{row.courseStatus === "COMPLETED" ? t("courses.screen12") : t("courses.screen11")}</Badge> : row.courseStatus === "DRAFT" ? <Badge color="yellow">{t("courses.screen35")}</Badge> : row.errorCount ? <Badge color="red">{row.errorCount}{" "}{sgeTranslate("languageAudit.313")}</Badge> : row.pendingCount || row.contextNeedsReview || row.school === "Sin escuela" ? <Badge color="yellow">{t("courses.screen36")}</Badge> : <Badge color="green">{t("courses.screen37")}</Badge> },
    ]} />
    <CourseBatchReviewModal groups={batchGroups} onClose={() => { setBatchGroups(null); setBatchMode(false); setBatchIds([]); }} onChanged={() => setRefresh(value => value + 1)} />
    <Pagination meta={{ page: currentPage, pageSize: 10, total: visibleRows.length, totalPages }} onPageChange={setPage} disabled={loading} />
  </div>;
}
