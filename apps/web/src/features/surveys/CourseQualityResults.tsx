import { useI18n } from "../../lib/i18n";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Modal, Skeleton, Table, TextField } from "@epi/ui";
import type { CourseComplementResultsDto } from "@epi/shared";
import { surveyApi } from "./api";
import { apiClient } from "../../lib/api-client";
import { formatDisplayNumber } from "../../shared/format-number";
import { ComplementResultsView } from "./ComplementaryInstrumentsPage";

type Instructor = { id: string; name: string; courses: { id: string }[] };
type InstructorResult = { instructor: { id: string; name: string }; commentsAvailable: boolean; courses: { courseId: string; responses: number; needsReview: number; questions: { id: string; text: string; answered: number; type: string; counts: Record<string, number>; comments: string[]; proposal: { percentage: number | null; favorable: number; total: number; rule: string } | null }[] }[] };

export function CourseQualityResults({ courseId, completed = false, onChanged }: { courseId: string | undefined; completed?: boolean; onChanged?: () => void }) {
  const { t } = useI18n();
  const [savingQuote, setSavingQuote] = useState(false);
  const [pending, setPending] = useState<Awaited<ReturnType<typeof surveyApi.pendingCourseCqs>> | null>(null);
  const [pendingOpen, setPendingOpen] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState("");
  const [pendingSearch, setPendingSearch] = useState("");
  const [attaching, setAttaching] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [quoteMessage, setQuoteMessage] = useState<string | null>(null);
  const [results, setResults] = useState<CourseComplementResultsDto[] | null>(null);
  const [instructors, setInstructors] = useState<InstructorResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true; setResults(null); setInstructors([]); setError(null);
    if (!courseId) { setResults([]); return; }
    void Promise.all([surveyApi.courseEdition(courseId), apiClient.get<Instructor[]>("/api/instructors"), surveyApi.pendingCourseCqs(courseId)]).then(async ([detail, instructors, pendingGroups]) => {
      const [rows, instructorRows] = await Promise.all([Promise.all(detail.instruments.filter(item => item.kind === "CQS" && item.linked).map(item => surveyApi.courseComplementResults(courseId, item.id))), Promise.all(instructors.filter(item => item.courses.some(course => course.id === courseId)).map(item => apiClient.get<InstructorResult>(`/api/instructors/${encodeURIComponent(item.id)}/cqs-results?${new URLSearchParams({ courseId })}`)))]);
      if (active) { setResults(rows); setInstructors(instructorRows); setPending(pendingGroups); }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : t("cqs.loadError")); });
    return () => { active = false; };
  }, [courseId, reload]);
  async function selectQuote(item: { name: string | null; text: string }) {
    if (!courseId || savingQuote || completed) return;
    setSavingQuote(true); setQuoteMessage(null); setError(null);
    try {
      const current = await surveyApi.courseReportDraft(courseId);
      const studentQuote = item.name ? `${item.text}\n— ${item.name}` : item.text;
      if (studentQuote.length > 5000) throw new Error(t("cqs.quoteTooLong"));
      await surveyApi.saveCourseReportDraft(courseId, current.revision, { ...current.draft, textContent: { ...current.draft.textContent, studentQuote } });
      setQuoteMessage(t("cqs.quoteSaved")); onChanged?.();
    } catch (reason) { setQuoteMessage(reason instanceof Error ? reason.message : t("cqs.quoteError")); }
    finally { setSavingQuote(false); }
  }
  async function attachGroup() {
    if (!courseId || !pending || attaching) return;
    const group = pending.groups.find(item => item.id === selectedGroup); if (!group) return;
    setAttaching(true); setAttachError(null);
    try { await surveyApi.attachPendingCourseCqs(courseId, { groupId: group.id, signature: group.signature, expectedRevision: pending.revision, expectedCount: group.count }); setPendingOpen(false); setSelectedGroup(""); setReload(value => value + 1); onChanged?.(); }
    catch (reason) { setAttachError(reason instanceof Error ? reason.message : t("cqs.attachError")); }
    finally { setAttaching(false); }
  }
  if (error) return <p role="alert" className="text-danger">{error}</p>;
  if (!results) return <Skeleton />;

  const normalizedSearch = pendingSearch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
  const filteredPending = (pending?.groups ?? []).filter(group => [group.group, group.instrument, group.date, ...group.instructors].some(value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().includes(normalizedSearch)));
  const topActivities = results.flatMap(result => result.distributions.filter(row => row.reportUse === "activity_satisfaction" && row.proposal?.percentage != null).map(row => ({ id: `${result.definitionId}-${row.id}`, name: row.text, proposal: row.proposal! }))).sort((a, b) => b.proposal.percentage! - a.proposal.percentage! || a.name.localeCompare(b.name)).slice(0, 5);
  return <div className="space-y-4">{!completed && !!pending?.groups.length && <Button variant="secondary" onClick={() => setPendingOpen(true)}>{t("i18nPass.agregar_instrumento_1")}</Button>}
  <Modal open={pendingOpen} title={t("i18nPass.agregar_instrumento_de_satisfaccion_2")} onClose={() => { if (!attaching) setPendingOpen(false); }} width="60rem" footer={<><Button variant="secondary" disabled={attaching} onClick={() => setPendingOpen(false)}>{t("i18nPass.cancelar_3")}</Button><Button disabled={!selectedGroup || attaching} loading={attaching} onClick={() => void attachGroup()}>{t("i18nPass.confirmar_4")}</Button></>}>{attachError && <p role="alert" className="mb-3 text-danger">{attachError} {t("cqs.reloadList")}</p>}<p className="mb-3 text-sm">{t("i18nPass.selecciona_un_grupo_de_respuestas_cqs_para_as_21")}</p><TextField label={t("i18nPass.buscar_instrumento_o_grupo_5")} value={pendingSearch} onChange={event => setPendingSearch(event.target.value)} /><Table rows={filteredPending} keyExtractor={group => group.id} pageSize={10} columns={[{key:"select", header:t("i18nPass.seleccionar_6"), render: group => <input type="radio" name="cqs-pending-group" aria-label={`${t("i18nPass.seleccionar_6")} ${group.group}, ${group.date}`} checked={selectedGroup === group.id} onChange={() => setSelectedGroup(group.id)} />},{key:"group",header:t("i18nPass.grupo_7"),render: group => <span>{group.group}<span className="block text-xs text-gray-500">{group.instrument}</span></span>},{key:"date",header:t("i18nPass.fecha_8")},{key:"count",header:t("i18nPass.numero_de_respuestas_9")},{key:"instructors",header:t("i18nPass.instructores_10"),render: group => group.instructors.join(", ") || t("i18nPass.unidentified")}]} /></Modal>
  {!results.length && <Card><p>{t("screens.0")}</p>{courseId && <Link className="text-primary underline" to={`/courses/${encodeURIComponent(courseId)}/complementary`}>{t("screens.1")}</Link>}</Card>}{results.map(result => <ComplementResultsView key={result.definitionId} result={result} />)}<Card><h2 className="font-semibold">{t("i18nPass.actividades_mejor_valoradas_12")}</h2><p className="my-2 text-sm">{t("i18nPass.hasta_cinco_actividades_con_mayor_porcentaje_13")}</p><Table rows={topActivities} keyExtractor={row => row.id} emptyText={t("i18nPass.no_hay_actividades_con_una_escala_reconocida_14")} columns={[{ key: "name", header: t("i18nPass.actividad_15") }, { key: "score", header: t("i18nPass.resultado_favorable_16"), render: row => `${formatDisplayNumber(row.proposal.percentage!)}% (${row.proposal.favorable}/${row.proposal.total})` }]} /></Card><Card><h2 className="font-semibold">{t("i18nPass.impact_quote_17")}</h2><p className="my-2 text-sm">{t("i18nPass.selecciona_una_respuesta_para_el_borrador_del_22")}</p>{quoteMessage && <p role="status">{quoteMessage}</p>}<Table rows={results.flatMap(result => (result.testimonials ?? []).map(item => ({ ...item, definitionId: result.definitionId })))} keyExtractor={item => `${item.definitionId}-${item.submissionId}-${item.questionId}`} pageSize={10} emptyText={t("i18nPass.no_hay_citas_disponibles_configura_las_pregun_23")} columns={[{ key: "text", header: t("i18nPass.respuesta_18"), render: item => <p className="max-w-xl whitespace-pre-wrap">{item.text}</p> }, { key: "name", header: t("i18nPass.nombre_19"), render: item => item.name ?? "Sin nombre" }, { key: "select", header: "", render: item => <Button size="sm" variant="secondary" disabled={savingQuote || completed} onClick={() => void selectQuote(item)}>{t("i18nPass.usar_en_el_reporte_20")}</Button> }]} /></Card><Card><h2 className="font-semibold">{t("screens.2")}</h2><p className="my-2 text-sm">{t("screens.3")}</p>{!instructors.some(item => item.courses.length) && <p>{t("screens.4")}</p>}{instructors.flatMap(item => item.courses.map(course => <section key={item.instructor.id} className="my-4 space-y-2"><h3 className="font-semibold">{item.instructor.name}</h3><p className="text-sm">{t("cqs.responses")}: {course.responses} · {t("cqs.review")}: {course.needsReview}</p><Table rows={course.questions} keyExtractor={question => question.id} pageSize={10} emptyText={t("screens.5")} columns={[{ key: "text", header: t("screens.6") }, { key: "answered", header: t("screens.7") }, { key: "proposal", header: t("screens.8"), render: question => question.proposal ? question.proposal.percentage === null ? t("screens.10") : `${formatDisplayNumber(question.proposal.percentage)}% (${question.proposal.favorable}/${question.proposal.total}) · ${t("cqs.pendingApproval")}` : t("screens.11") }, { key: "answers", header: t("screens.9"), render: question => question.type === "OPEN_TEXT" ? item.commentsAvailable ? question.comments.join(" · ") || t("screens.12") : t("screens.13") : Object.entries(question.counts).map(([option, count]) => `${option}: ${count}`).join(" · ") || t("screens.10") }]} /></section>))}</Card></div>;
}
