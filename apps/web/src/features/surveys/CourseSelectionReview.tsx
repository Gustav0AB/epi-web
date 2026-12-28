import { RefreshInstrumentData } from "./RefreshInstrumentData";
import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { useI18n } from "../../lib/i18n";
import { Skeleton } from "@epi/ui";
import { CourseQualityResults } from "./CourseQualityResults";
import { CourseGroupingCorrection } from "./CourseGroupingCorrection";
import { classifyCourseQuestions, comparableCourseResults, visibleCourseCategorySelection } from "./course-other-questions";
import { jotformDisplayText } from "./jotform-display";
import { courseReviewWarnings, submittedDay } from "./review-warnings";
import { tabClass } from "../../shared/components/TabNavigation";
import { courseResultCategories, selectCourseResultCategories, type CourseReportDraftDto } from "@epi/shared";
import { CourseCategorySelector } from "./CourseComparison";
import { CourseAnswerReview } from "./CourseAnswerReview";
import { useAuthStore } from "../../store/auth.store";
import { CourseResultsView } from "./CourseResultsPage";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { CourseResultsDto, SiteDto, CourseSubmissionDto, SurveyGroupSearchRow } from "@epi/shared";
import { Button, Card, Dropdown, Label, Modal, Table, TextField } from "@epi/ui";
import { surveyApi } from "./api";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";

type Props = { groups: SurveyGroupSearchRow[]; sites: SiteDto[]; onBack: () => void };

export function CourseSelectionReview({ groups, sites, onBack }: Props) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const { t, lang } = useI18n();
  const [deleting, setDeleting] = useState<CourseSubmissionDto | null>(null);
  const role = useAuthStore(state => state.currentUser?.role);
  const navigate = useNavigate();
  const [courseId, setCourseId] = useState(groups.length === 1 ? groups[0]?.courseId : undefined);
  const completed = groups.some(group => group.courseStatus === "COMPLETED");
  const [includedCategories, setIncludedCategories] = useState<string[]>([]);
  const [storedDraft, setStoredDraft] = useState<CourseReportDraftDto | null>(null);
  const [result, setResult] = useState<CourseResultsDto | null>(null);
  const [resultError, setResultError] = useState<string | null>(null);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [details, setDetails] = useState<"warnings" | "methodology" | null>(null);
  const [answerReview, setAnswerReview] = useState<{ submissionId: string | null; onlyBlanks: boolean } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionError, setCorrectionError] = useState("");
  const [schoolEditOpen, setSchoolEditOpen] = useState(false);
  const [editOpenPublic, setEditOpenPublic] = useState(false);
  const [confirmed, setConfirmed] = useState(groups.some(group => group.courseStatus === "REVIEWED" || group.courseStatus === "COMPLETED"));
  const [linkOpen, setLinkOpen] = useState(false);
  const [tab, setTab] = useState("learning");
  const [responses, setResponses] = useState<CourseSubmissionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [mainSchool, setMainSchool] = useState(groups.find(group => group.courseStatus === "DRAFT")?.school ?? "");
  const [isOpenPublic, setIsOpenPublic] = useState(false);
  const [editingParticipants, setEditingParticipants] = useState(false);
  const [participants, setParticipants] = useState(String(groups.find(group => group.courseId)?.confirmedParticipants ?? groups.reduce((sum, group) => sum + group.preCount, 0)));

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(null);
    void Promise.all((courseId ? groups.slice(0, 1) : groups).map(group => {
      if (!group.siteId) throw new Error("El grupo no tiene un sitio disponible");
      return surveyApi.courseDetail({ groupId: courseId ?? group.id, siteId: group.siteId, school: group.school.slice(0, 500), date: group.date });
    })).then(pages => {
      if (!cancelled) setResponses([...new Map(pages.flat().map(row => [row.id, row])).values()]);
    }).catch(error => { if (!cancelled) setError(error instanceof Error ? error.message : "No se pudieron cargar las respuestas"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [groups, revision, courseId]);

  useEffect(() => {
    let cancelled = false;
    setResult(null); setResultError(null);
    if (courseId && confirmed) void Promise.all([surveyApi.courseResults(courseId), surveyApi.courseReportDraft(courseId)]).then(([result, draft]) => {
      if (!cancelled) { setResult(result); setParticipants(result.expectedParticipants === null ? "" : String(result.expectedParticipants)); setStoredDraft(draft); setIncludedCategories(result.categorySelection?.included ?? draft.draft.categories ?? courseResultCategories(result)); }
    }).catch(error => { if (!cancelled) setResultError(error instanceof Error ? error.message : "No se pudieron cargar los resultados"); });
    return () => { cancelled = true; };
  }, [courseId, confirmed, revision]);

  const { hiddenCategories: oneMomentCategories, otherQuestions } = classifyCourseQuestions(result?.questionObservations?.filter(item => item.definitionId === result.primaryDefinitionId) ?? []);
  const availableCategories = result?.categorySelection ? [...result.categorySelection.included, ...result.categorySelection.excluded].sort((a, b) => a.localeCompare(b)) : result ? courseResultCategories(result) : [];
  const categorySelection = visibleCourseCategorySelection(availableCategories, includedCategories, oneMomentCategories);
  const publicationPreview = useMemo(() => {
    if (!result || !categorySelection.included.length) return null;
    if (completed) return result;
    try { return selectCourseResultCategories(result, categorySelection.included); }
    catch { return null; }
  }, [result, includedCategories, completed, oneMomentCategories.size]);

  const comparablePreview = useMemo(() => {
    if (!publicationPreview) return null;
    try { return comparableCourseResults(publicationPreview, oneMomentCategories); }
    catch { return null; }
  }, [publicationPreview, result]);

  async function saveCategories() {
    if (!courseId || !result || !storedDraft || !publicationPreview || !comparablePreview) return;
    setSaving(true); setError(null);
    try {
      await surveyApi.saveCourseReportDraft(courseId, result.revision, { ...storedDraft.draft, categories: categorySelection.included });
      setRevision(value => value + 1);
    } catch (error) { setError(error instanceof Error ? error.message : "No se pudieron guardar las categorías"); }
    finally { setSaving(false); }
  }

  async function complete() {
    if (!courseId || !result || !storedDraft || !publicationPreview || !comparablePreview) return;
    setSaving(true); setError(null);
    try {
      await surveyApi.saveCourseReportDraft(courseId, result.revision, { ...storedDraft.draft, categories: categorySelection.included, from: undefined, to: undefined });
      navigate(`/reports/prepare/${encodeURIComponent(courseId)}`);
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo completar el curso");
      setCompleteOpen(false); setRevision(value => value + 1);
    } finally { setSaving(false); }
  }

  async function correctMoment(row: CourseSubmissionDto, value: string) {
    if (value !== "PRE" && value !== "POST" && value !== "original") return;
    setSaving(true); setError(null);
    try {
      await surveyApi.setSubmissionMoment(row.id, value === "original" ? null : value, row.contextRevision);
      setRevision(value => value + 1);
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo corregir el momento");
    } finally { setSaving(false); }
  }
  async function deleteResponse() {
    if (!deleting) return;
    setSaving(true); setError(null);
    try { await surveyApi.deleteCourseSubmission(deleting.id, deleting.contextRevision); setDeleting(null); setRevision(value => value + 1); }
    catch (error) { setError(error instanceof Error ? error.message : "No se pudo eliminar la respuesta"); setDeleting(null); setRevision(value => value + 1); }
    finally { setSaving(false); }
  }
  async function saveParticipants() {
    if (!courseId || !result) return;
    const value = Number(participants);
    if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647) return;
    setSaving(true); setError(null);
    try {
      await surveyApi.setCourseTotalParticipants(courseId, result.revision, value);
      setEditingParticipants(false); setRevision(current => current + 1);
    } catch (reason) { setError(reason instanceof Error ? reason.message : (lang === "es" ? "No se pudo guardar el total de alumnos" : "Could not save the total number of participants")); }
    finally { setSaving(false); }
  }
  async function saveMainSchool() {
    if (!courseId || !result) return;
    setSaving(true); setError(null);
    try {
      await surveyApi.setCourseMainSchool(courseId, result.revision, editOpenPublic ? "" : mainSchool, editOpenPublic);
      setSchoolEditOpen(false); setRevision(value => value + 1);
    } catch (error) { setError(error instanceof Error ? error.message : "No se pudo corregir la escuela principal"); setSchoolEditOpen(false); setRevision(value => value + 1); }
    finally { setSaving(false); }
  }
  async function confirm(corrections?: { id: string; activity?: string; date?: string; school?: string; moment?: "PRE" | "POST" }[], correctedSchool?: string) {
    setSaving(true); setError(null);
    try {
      const saved = await surveyApi.confirmCourseSelection(Number(participants), responses.map(row => ({ id: row.id, contextRevision: row.contextRevision })), isOpenPublic ? "" : correctedSchool ?? mainSchool, isOpenPublic, corrections, groups.length > 1);
      setCourseId(saved.courseId);
      setConfirmed(true);
      setConfirmOpen(false); setCorrectionOpen(false);
      if (correctedSchool !== undefined) setMainSchool(correctedSchool);
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo confirmar el curso";
      setCorrectionError(message); setError(message);
      setConfirmOpen(false); setCorrectionOpen(true);
    } finally { setSaving(false); }
  }
  const schools = [...new Set(responses.filter(row => !row.reviewExcluded).map(row => row.confirmedContext?.school ?? row.schoolContext?.school).filter((name): name is string => !!name?.trim()))].sort((a, b) => a.localeCompare(b));
  const selectionTooLarge = responses.length > 2000;
  const pre = responses.filter(row => !row.reviewExcluded && row.surveyMoment === "PRE").length;
  const post = responses.filter(row => !row.reviewExcluded && row.surveyMoment === "POST").length;
  const warnings = courseReviewWarnings(responses);
  const blanks = responses.filter(row => !row.reviewExcluded).reduce((sum, row) => sum + row.answers.filter(answer => !answer.value.trim()).length, 0);

  return <div className="sge-course-review space-y-4">
    <Label variant="title" as="h1" className="block">{confirmed ? result?.name ?? "Curso confirmado" : courseId ? "Curso pendiente de revisión" : "Revisión de la selección"}</Label>
    <Button variant="ghost" disabled={saving} onClick={onBack}>{sgeTranslate("languageAudit.131")}</Button>
      <Card>
        <div className="flex flex-wrap items-end gap-4">
          <TextField label={sgeTranslate("languageAudit.132")} disabled={saving || confirmed && !editingParticipants} type="number" min={1} step={1} value={participants} onChange={event => setParticipants(event.target.value)} />
          {confirmed && !completed && result && (editingParticipants ? <><Button disabled={saving || !Number.isSafeInteger(Number(participants)) || Number(participants) < 1 || Number(participants) > 2147483647} onClick={() => void saveParticipants()}>{lang === "es" ? "Guardar y recalcular" : "Save and recalculate"}</Button><Button variant="secondary" disabled={saving} onClick={() => { setParticipants(result.expectedParticipants === null ? "" : String(result.expectedParticipants)); setEditingParticipants(false); setError(null); }}>{lang === "es" ? "Cancelar" : "Cancel"}</Button></> : <Button variant="secondary" disabled={saving || loading} onClick={() => setEditingParticipants(true)}>{lang === "es" ? "Editar alumnos" : "Edit participants"}</Button>)}


        </div>
        {selectionTooLarge && <p role="alert" className="mt-2 text-danger">{sgeTranslate("languageAudit.133")}{" "}{responses.length}{" "}{sgeTranslate("languageAudit.134")}</p>}
        <p className="mt-2 text-sm">{confirmed ? "Curso revisado. Puedes continuar con las categorías y los resultados." : "El total inicial corresponde a Pre. Se guarda al confirmar el curso."}</p>
        <h2 className="mt-4 font-semibold">{translateScreen("surveySetup.step1")}</h2>
        <dl className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-2 xl:grid-cols-4">
          <div><dt className="text-sm text-gray-500">{translateScreen("interface.long0")}</dt><dd>{confirmed ? result?.school ?? <Skeleton lines={1} /> : isOpenPublic ? translateScreen("translationReview.openPublic") : mainSchool || translateScreen("translationReview.selectConfirm")}</dd>{confirmed && !completed && result && <Button size="sm" variant="secondary" disabled={saving || loading} onClick={() => { setMainSchool(result.isOpenPublic ? "" : result.school); setEditOpenPublic(result.isOpenPublic ?? false); setSchoolEditOpen(true); }}>{translateScreen("translationReview.editSchool")}</Button>}</div><div><dt className="text-sm text-gray-500">{translateScreen("translationReview.otherSchools")}</dt><dd>{schools.filter(name => name !== (confirmed ? result?.school : isOpenPublic ? "" : mainSchool)).join(", ") || translateScreen("translationReview.none")}</dd></div>
          <div><dt className="text-sm text-gray-500">{translateScreen("reports.site")}</dt><dd>{[...new Set(groups.map(group => sites.find(site => site.id === group.siteId)?.name ?? "Sin sitio"))].join(", ")}</dd></div>
          <div><dt className="text-sm text-gray-500">{translateScreen("translationReview.dates")}</dt><dd>{[...new Set(groups.flatMap(group => group.dates ?? [group.date]))].sort().join(", ")}</dd></div>
          <div><dt className="text-sm text-gray-500">{translateScreen("interface.long1")}</dt><dd>Pre {pre} · Post {post}</dd></div>
          {result && <><div><dt className="text-sm text-gray-500">{translateScreen("surveyGroups.review")}</dt><dd>{result.revision}</dd></div><div><dt className="text-sm text-gray-500">{translateScreen("translationReview.lastCalculation")}</dt><dd>{new Date(result.calculatedAt).toLocaleString("es")}</dd></div><div><dt className="text-sm text-gray-500">{translateScreen("translationReview.excludedReview")}</dt><dd>{result.excludedReceipts} / {result.contextPendingReceipts + result.sourcePendingReceipts}</dd></div></>}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
          <Button disabled={confirmed || loading || saving || selectionTooLarge || !responses.length || !Number.isSafeInteger(Number(participants)) || Number(participants) < 1} onClick={() => setConfirmOpen(true)}>{completed ? "Curso completado" : confirmed ? "Curso revisado" : "Confirmar curso"}</Button>
          {confirmed && !completed && (role === "system_admin" || role === "org_admin") && <Button disabled={loading || saving || !comparablePreview || !storedDraft} onClick={() => setCompleteOpen(true)}>{translateScreen("interface.extra30")}</Button>}
          {publicationPreview && <><Button variant="ghost" onClick={() => setDetails("warnings")}>{translateScreen("interface.extra29")}</Button><Button variant="ghost" onClick={() => setDetails("methodology")}>{translateScreen("interface.extra6")}</Button></>}
        </div>
      </Card>
    <div role="tablist" aria-label={t("nav.evaluations")} className="flex flex-wrap gap-2 border-b border-gray-200">
      {([["learning", t("review.learning")], ["other", t("review.other")], ["data", t("review.data")], ["quality", t("review.quality")]] as const).map(([id, title]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tabClass(tab === id)} onClick={() => setTab(id)}>{title}</button>)}
    </div>
    {error && <div role="alert"><p className="text-danger">{error}</p><Button disabled={saving} onClick={() => setRevision(value => value + 1)}>{translateScreen("translationReview.reloadResponses")}</Button></div>}
    {tab === "data" && <>
      <Card><h2 className="font-semibold">{sgeTranslate("languageAudit.135")}{" "}{responses.length}{" "}{sgeTranslate("languageAudit.136")}{blanks > 0 ? ` · ${blanks} respuestas vacías` : ""}</h2><div className="mt-4"><p className="mb-3 text-sm">{translateScreen("interface.long5")}</p>
        {blanks > 0 && <div className="mb-3"><p role="status" className="text-amber-700">{sgeTranslate("languageAudit.137")}{" "}{blanks}{" "}{sgeTranslate("languageAudit.138")}</p><Button variant="ghost" size="sm" onClick={() => setAnswerReview({ submissionId: null, onlyBlanks: true })}>{translateScreen("interface.long2")}</Button><p className="text-sm">{translateScreen("interface.long3")}</p></div>}
        {warnings.size > 0 && <p role="status" className="mb-3 text-sm text-amber-700">{sgeTranslate("languageAudit.137")}{" "}{warnings.size}{" "}{sgeTranslate("languageAudit.139")}</p>}
        <p className="mb-3 text-sm text-gray-500">{translateScreen("interface.long4")}</p>
        <Table rows={responses} keyExtractor={row => row.id} loading={loading} pageSize={10} columns={[
          { key: "submission", header: t("review.submission"), render: row => `${t("review.submission")} ${responses.indexOf(row) + 1}` },
          { key: "submissionId", header: sgeTranslate("languageAudit.140"), render: row => row.jotformSubmissionId },
          { key: "age", header: t("review.age"), render: row => row.age ?? t("review.missing") },
          { key: "submittedAt", header: t("review.date"), render: row => { const original = submittedDay(row.submittedAt); if (original) { const [year, month, day] = original.split("-"); const time = /^[0-9-]{10}[T ]([0-9]{2}:[0-9]{2})/.exec(row.submittedAt ?? "")?.[1]; return <span title={translateScreen("interface.extra25")}>{`${day}/${month}/${year}`}{time && <small className="block text-gray-500">{time}</small>}</span>; } const date = new Date(row.receivedAt); return Number.isNaN(date.getTime()) ? "Sin fecha" : <span title={sgeTranslate("languageAudit.141")}>{date.toLocaleDateString("es-MX")}<small className="block text-gray-500">{sgeTranslate("languageAudit.142")}</small></span>; } },
          { key: "school", header: t("review.school"), render: row => row.confirmedContext?.school ?? row.schoolContext?.school ?? "Sin escuela" },
          { key: "moment", header: t("review.moment"), render: row => <Dropdown aria-label={`Momento del envío ${responses.indexOf(row) + 1}`} disabled={completed || saving || loading} value={row.surveyMoment} options={[{ value: "PRE", label: "Pre" }, { value: "POST", label: "Post" }, { value: "original", label: translateScreen("interface.extra28") }]} onChange={value => void correctMoment(row, value)} /> },
          { key: "review", header: sgeTranslate("languageAudit.143"), render: row => row.reviewMoment ? "Corregido manualmente" : "Formulario" },
          { key: "warnings", header: translateScreen("surveyGroups.review"), render: row => row.reviewExcluded ? "Excluido" : warnings.get(row.id)?.map(message => <p key={message} className="text-sm text-amber-700">{message}</p>) ?? "Sin avisos" },
          { key: "answers", header: t("review.answers"), render: row => <Button variant="secondary" size="sm" onClick={() => setAnswerReview({ submissionId: row.id, onlyBlanks: false })}>{t("review.view")} ({row.answers.length})</Button> },
          ...(!completed && (role === "system_admin" || role === "org_admin") ? [{ key: "delete", header: "", render: (row: CourseSubmissionDto) => <Button variant="secondary" size="sm" disabled={saving || loading} onClick={() => setDeleting(row)}>{t("review.remove")}</Button> }] : []),
        ]} />
      </div></Card>
    </>}
    {tab === "learning" ? <><RefreshInstrumentData courseId={courseId ?? ""} kind="LEARNING" definitionIds={result?.primaryDefinitionId ? [result.primaryDefinitionId] : []} onChanged={() => setRevision(value => value + 1)} />
      {resultError && <div role="alert"><p className="text-danger">{resultError}</p><Button disabled={saving} onClick={() => setRevision(value => value + 1)}>{translateScreen("translationReview.reloadResults")}</Button></div>}
      {confirmed && !result && !resultError && <Skeleton />}
      {result && <>
        {oneMomentCategories.size > 0 && <p className="text-sm">{translateScreen("interface.long6")}</p>}
        <CourseCategorySelector available={categorySelection.visible} included={categorySelection.included} onChange={setIncludedCategories} disabled={saving || completed} />
        {!categorySelection.included.length && <p role="alert" className="text-danger">{translateScreen("interface.long7")}</p>}
        {!completed && <Button variant="secondary" disabled={saving || !comparablePreview || !storedDraft} onClick={() => void saveCategories()}>{translateScreen("interface.long8")}</Button>}
        {comparablePreview && <CourseResultsView result={{ ...comparablePreview, questions: comparablePreview.questions.filter(question => !otherQuestions.some(item => item.id === question.id)) }} availableCategories={categorySelection.visible} hideCategorySelector details={details} onDetailsClose={() => setDetails(null)} />}
      </>}
    </> : tab === "other" && confirmed && !result && !resultError ? <Skeleton /> : tab === "other" ? <Card><h2 className="font-semibold">{translateScreen("review.other")}</h2><p className="my-3 text-sm">{translateScreen("interface.long9")}</p><Table rows={otherQuestions} pageSize={10} keyExtractor={row => `${row.definitionId}-${row.id}`} emptyText={translateScreen("translationReview.noQuestions")} columns={[{ key: "text", header: translateScreen("jotformCatalog.question"), render: row => jotformDisplayText(row.text) }, { key: "type", header: translateScreen("scoring.table.type"), render: row => row.role === "INFORMATIONAL" || row.type === "OPEN_TEXT" ? translateScreen("translationReview.informational") : ({ LIKERT: translateScreen("translationReview.likert"), ONE_ANSWER: translateScreen("translationReview.correctAnswer"), FREQUENCY: translateScreen("translationReview.frequency") } as Record<string, string>)[row.type] ?? row.type }, { key: "count", header: translateScreen("translationReview.responsesReceived"), render: row => row.pre + row.post }, { key: "moment", header: translateScreen("review.moment"), render: row => row.pre && row.post ? `Pre: ${row.pre} · Post: ${row.post}` : row.pre ? `Pre: ${row.pre}` : row.post ? `Post: ${row.post}` : translateScreen("translationReview.noResponses") }]} /></Card> : tab === "quality" ? <CourseQualityResults courseId={courseId} completed={completed} onChanged={() => setRevision(value => value + 1)} /> : null}
    <Modal open={deleting !== null} title={t("review.deleteTitle")} onClose={() => { if (!saving) setDeleting(null); }} footer={<><Button variant="secondary" disabled={saving} onClick={() => setDeleting(null)}>{t("review.cancel")}</Button><Button loading={saving} onClick={() => void deleteResponse()}>{t("review.remove")}</Button></>}><p>{t("review.deletePrompt")}</p><p>Submission ID: {deleting?.jotformSubmissionId}</p></Modal>
    <Modal open={answerReview !== null} width="60rem" title={answerReview?.onlyBlanks ? "Preguntas sin contestar" : "Preguntas y respuestas del envío"} onClose={() => setAnswerReview(null)}>
      <CourseAnswerReview submissions={responses} submissionId={answerReview?.submissionId ?? null} onlyBlanks={answerReview?.onlyBlanks ?? false} />
    </Modal>
    <Modal open={completeOpen} width="60rem" title={translateScreen("translationReview.completeCourse")} onClose={() => { if (!saving) setCompleteOpen(false); }} footer={<><Button variant="secondary" disabled={saving} onClick={() => setCompleteOpen(false)}>{translateScreen("unregistered.cancel")}</Button><Button loading={saving} onClick={() => void complete()}>{translateScreen("interface.extra30")}</Button></>}>
      <p className="font-semibold">{translateScreen("interface.long10")}</p><p>{categorySelection.included.join(", ") || translateScreen("translationReview.none")}</p>
      <p className="mt-3 font-semibold">{translateScreen("interface.long11")}</p><p>{categorySelection.excluded.join(", ") || translateScreen("translationReview.none")}</p>
      <p className="my-3">{translateScreen("interface.long12")}</p>
      <p>{translateScreen("interface.long13")}</p>
    </Modal>
    <Modal open={schoolEditOpen} title={translateScreen("translationReview.editMainSchool")} onClose={() => { if (!saving) setSchoolEditOpen(false); }} footer={<><Button variant="secondary" disabled={saving} onClick={() => setSchoolEditOpen(false)}>{translateScreen("unregistered.cancel")}</Button><Button loading={saving} disabled={(!editOpenPublic && !schools.includes(mainSchool)) || (editOpenPublic === Boolean(result?.isOpenPublic) && (editOpenPublic || mainSchool === result?.school))} onClick={() => void saveMainSchool()}>{translateScreen("interface.long14")}</Button></>}>
      <Dropdown label={translateScreen("courses.screen16")} value={editOpenPublic ? "public" : "school"} options={[{ value: "school", label: translateScreen("courses.screen14") }, { value: "public", label: translateScreen("courses.screen17") }]} onChange={value => setEditOpenPublic(value === "public")} />
      {!editOpenPublic && <Dropdown label={translateScreen("interface.extra31")} value={mainSchool} options={[{ value: "", label: translateScreen("interface.extra32") }, ...schools.map(name => ({ value: name, label: name }))]} onChange={setMainSchool} />}
      <p>{translateScreen("interface.long15")}</p>
    </Modal>
    <Modal open={confirmOpen} width="60rem" title={translateScreen("interface.extra33")} onClose={() => { if (!saving) setConfirmOpen(false); }} footer={<><Button variant="secondary" disabled={saving} onClick={() => setConfirmOpen(false)}>{translateScreen("unregistered.cancel")}</Button><Button variant="secondary" disabled={saving} onClick={() => { setConfirmOpen(false); setCorrectionError(lang === "en" ? "Review the information before grouping." : "Revisa los datos que deben coincidir antes de agrupar."); setCorrectionOpen(true); }}>{lang === "en" ? "Correct information" : "Corregir datos"}</Button><Button loading={saving} disabled={!isOpenPublic && (!mainSchool || !schools.includes(mainSchool))} onClick={() => void confirm()}>{translateScreen("interface.extra33")}</Button></>}>
      <Dropdown label={translateScreen("courses.screen16")} value={isOpenPublic ? "public" : "school"} options={[{ value: "school", label: translateScreen("courses.screen14") }, { value: "public", label: translateScreen("courses.screen17") }]} onChange={value => setIsOpenPublic(value === "public")} />
      {!isOpenPublic && <><Dropdown label={translateScreen("interface.extra31")} value={mainSchool} options={[{ value: "", label: translateScreen("interface.extra32") }, ...schools.map(name => ({ value: name, label: name }))]} onChange={setMainSchool} />{!schools.length && <p role="alert">{translateScreen("interface.long16")}</p>}</>}<p>{sgeTranslate("languageAudit.144")}{" "}{schools.filter(name => isOpenPublic || name !== mainSchool).join(", ") || translateScreen("translationReview.none")}.</p><p>{sgeTranslate("languageAudit.145")}{" "}{pre}{" "}{sgeTranslate("languageAudit.146")}{" "}{post}{" "}{sgeTranslate("languageAudit.147")}{" "}{participants}{" "}{sgeTranslate("languageAudit.148")}</p>
    </Modal>
    <CourseGroupingCorrection open={correctionOpen} error={correctionError} rows={responses} saving={saving} initialSchool={mainSchool} isOpenPublic={isOpenPublic} onClose={() => setCorrectionOpen(false)} onApply={(corrections, school) => void confirm(corrections, school)} />
    <Modal open={linkOpen} width="60rem" title={sgeTranslate("languageAudit.149")} onClose={() => setLinkOpen(false)} footer={<><Button variant="secondary" onClick={() => setLinkOpen(false)}>{translateScreen("unregistered.cancel")}</Button><Button disabled>{sgeTranslate("languageAudit.150")}</Button></>}>
      <p className="mb-3">{sgeTranslate("languageAudit.151")}</p>
      <Dropdown label={translateScreen("surveySetup.instrument")} value="" disabled options={[{ value: "", label: translateScreen("screens.34") }]} onChange={() => {}} />
      <Table rows={[] as { id: string }[]} keyExtractor={row => row.id} emptyText={sgeTranslate("languageAudit.152")} columns={[{ key: "id", header: sgeTranslate("languageAudit.153") }]} />
    </Modal>
  </div>;
}
