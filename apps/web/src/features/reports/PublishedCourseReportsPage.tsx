import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { Skeleton } from "@epi/ui";
import { useEffect, useState } from "react";
import { ReportTabs } from "./ReportTabs";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { CourseEditionsPage, CourseReportPublication, CourseReportPublicationsPage } from "@epi/shared";
import { Button, Card, Label, Pagination, Table } from "@epi/ui";
import { useAuthStore } from "../../store/auth.store";
import { surveyApi } from "../surveys/api";
import { ReportRenderer } from "./components/ReportRenderer";
import { DocumentReportPage } from "./DocumentReportPage";
import { courseReportFilename } from "./lib/report-filename";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";

export function PublishedCourseReportsPage() {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const { publicationId } = useParams();
  const navigate = useNavigate();
  const [reopening, setReopening] = useState(false);
  const user = useAuthStore(state => state.currentUser);
  const canPrepare = user?.role === "system_admin" || user?.role === "org_admin" || !!user?.featureKeys.includes("surveys");
  const [courses, setCourses] = useState<CourseEditionsPage | null>(null);
  const [coursePage, setCoursePage] = useState(1);
  const [courseError, setCourseError] = useState<string | null>(null);
  const [mode, setMode] = useState<"interactive" | "document">("document");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<CourseReportPublicationsPage | null>(null);
  const [publication, setPublication] = useState<CourseReportPublication | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setPublication(null);
    setList(null);
    setError(null);
    setMode("document");
    setLoading(true);

    const request = publicationId
      ? surveyApi.publishedCourseReport(publicationId).then(value => { if (!cancelled) setPublication(value); })
      : surveyApi.publishedCourseReports(page).then(value => { if (!cancelled) setList(value); });

    void request
      .catch(error => { if (!cancelled) setError(error instanceof Error ? error.message : "No se pudieron consultar las publicaciones"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [publicationId, page]);

  useEffect(() => {
    if (publicationId || !canPrepare) return;
    let cancelled = false;
    setCourseError(null);
    void surveyApi.courseEditions(`?status=REVIEWED&page=${coursePage}`).then(value => { if (!cancelled) setCourses(value); })
      .catch(reason => { if (!cancelled) setCourseError(reason instanceof Error ? reason.message : "No se pudieron consultar los cursos revisados"); });
    return () => { cancelled = true; };
  }, [publicationId, canPrepare, coursePage]);

  const selected = publication?.id === publicationId ? publication : null;
  async function reopen() {
    if (!selected || reopening || !window.confirm(translateScreen("report.reopenConfirm"))) return;
    setReopening(true); setError(null);
    try { const course = await surveyApi.courseEdition(selected.courseId); await surveyApi.reopenCourseReport(selected.courseId, course.revision, selected.version); navigate(`/reports/prepare/${encodeURIComponent(selected.courseId)}`); }
    catch (reason) { setError(reason instanceof Error ? reason.message : translateScreen("report.reopenError")); }
    finally { setReopening(false); }
  }

  return (
    <div className="sge-published-reports space-y-4">
      <Label variant="title">{translateScreen("nav.reports")}</Label>
      {canPrepare && <ReportTabs />}
      <div className="flex flex-wrap items-center gap-3">
        {publicationId && <Link className="sge-action-link" to="/reports">{sgeTranslate("languageAudit.258")}</Link>}
      </div>
      {loading && <Skeleton />}
      {error && <p role="alert" className="text-danger">{error}</p>}
      {!publicationId && canPrepare && <Card><h2 className="mb-3 font-semibold">{sgeTranslate("languageAudit.259")}</h2>
        {courseError && <p role="alert" className="text-danger">{courseError}</p>}
        {courses && <><Table rows={courses.rows} keyExtractor={row => row.id} emptyText={sgeTranslate("languageAudit.260")} columns={[
          { key: "name", header: translateScreen("courses.screen34") }, { key: "school", header: translateScreen("surveyGroups.detectedSchool") }, { key: "siteName", header: translateScreen("reports.site") },
          { key: "status", header: translateScreen("surveys.filter.status"), render: () => "Revisado" },
          { key: "open", header: translateScreen("interface.extra4"), render: row => <Link className="sge-action-link" to={`/reports/prepare/${encodeURIComponent(row.id)}`}>{translateScreen("screens.55")}</Link> },
        ]} />{courses.totalPages > 1 && <Pagination meta={{ page: courses.page, pageSize: 25, total: courses.total, totalPages: courses.totalPages }} onPageChange={setCoursePage} />}</>}
      </Card>}
      {!publicationId && list && <Card><h2 className="mb-3 font-semibold">{translateScreen("nav.publishedReports")}</h2>
        <Table rows={list.rows} keyExtractor={row => row.id} emptyText={sgeTranslate("languageAudit.261")} columns={[
          { key: "name", header: translateScreen("courses.screen34") },
          { key: "school", header: translateScreen("surveyGroups.detectedSchool") },
          { key: "version", header: translateScreen("reportAssignments.table.version") },
          { key: "createdAt", header: sgeTranslate("languageAudit.262"), render: row => new Date(row.createdAt).toLocaleString("es") },
          { key: "open", header: translateScreen("interface.extra4"), render: row => <Link className="sge-action-link" to={`/reports/${encodeURIComponent(row.id)}`}>{sgeTranslate("languageAudit.263")}</Link> },
        ]} />
        {list.totalPages > 1 && <Pagination meta={{ page: list.page, pageSize: 25, total: list.total, totalPages: list.totalPages }} onPageChange={setPage} />}
      </Card>}
      {selected && <>
        <div className="flex flex-wrap gap-2">
          {(user?.role === "system_admin" || user?.role === "org_admin") && <Button variant="secondary" loading={reopening} onClick={() => void reopen()}>{translateScreen("report.reopen")}</Button>}
          <Button variant={mode === "document" ? "primary" : "secondary"} onClick={() => setMode("document")}>{sgeTranslate("languageAudit.264")}</Button>
          <Button variant={mode === "interactive" ? "primary" : "secondary"} onClick={() => setMode("interactive")}>{sgeTranslate("languageAudit.265")}</Button>
        </div>
        {mode === "document" ? (
          <DocumentReportPage
            template={selected.snapshot.document.template}
            data={{ ...selected.snapshot.document.data, texts: { ...selected.snapshot.document.data.texts, siteId: selected.snapshot.result.siteId } }}
            filename={courseReportFilename(selected.courseDates ?? [], selected.school)}
            appliedFilters={[
              { label: translateScreen("courses.screen34"), value: selected.name },
              { label: translateScreen("surveyGroups.detectedSchool"), value: selected.school },
              { label: sgeTranslate("languageAudit.266"), value: String(selected.version) },
              { label: translateScreen("interface.extra3"), value: new Date(selected.createdAt).toLocaleString("es") },
            ]}
            notice={`Publicado · Aprendizaje · versión ${selected.version}`}
          />
        ) : (
          <ReportRenderer template={selected.snapshot.document.template} data={{ ...selected.snapshot.document.data, texts: { ...selected.snapshot.document.data.texts, siteId: selected.snapshot.result.siteId } }} mode="immersive" />
        )}
      </>}
    </div>
  );
}
