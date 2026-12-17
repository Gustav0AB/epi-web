import { useI18n } from "../../lib/i18n";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Skeleton, Table } from "@epi/ui";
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
  const [quoteMessage, setQuoteMessage] = useState<string | null>(null);
  const [results, setResults] = useState<CourseComplementResultsDto[] | null>(null);
  const [instructors, setInstructors] = useState<InstructorResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true; setResults(null); setInstructors([]); setError(null);
    if (!courseId) { setResults([]); return; }
    void Promise.all([surveyApi.courseEdition(courseId), apiClient.get<Instructor[]>("/api/instructors")]).then(async ([detail, instructors]) => {
      const [rows, instructorRows] = await Promise.all([Promise.all(detail.instruments.filter(item => item.kind === "CQS" && item.linked).map(item => surveyApi.courseComplementResults(courseId, item.id))), Promise.all(instructors.filter(item => item.courses.some(course => course.id === courseId)).map(item => apiClient.get<InstructorResult>(`/api/instructors/${encodeURIComponent(item.id)}/cqs-results?${new URLSearchParams({ courseId })}`)))]);
      if (active) { setResults(rows); setInstructors(instructorRows); }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "No se pudieron cargar los resultados de calidad."); });
    return () => { active = false; };
  }, [courseId]);
  async function selectQuote(item: { name: string | null; text: string }) {
    if (!courseId || savingQuote || completed) return;
    setSavingQuote(true); setQuoteMessage(null); setError(null);
    try {
      const current = await surveyApi.courseReportDraft(courseId);
      const studentQuote = item.name ? `${item.text}\n— ${item.name}` : item.text;
      if (studentQuote.length > 5000) throw new Error("La cita y el nombre superan el límite de 5000 caracteres.");
      await surveyApi.saveCourseReportDraft(courseId, current.revision, { ...current.draft, textContent: { ...current.draft.textContent, studentQuote } });
      setQuoteMessage("Cita guardada en el borrador del reporte."); onChanged?.();
    } catch (reason) { setQuoteMessage(reason instanceof Error ? reason.message : "No se pudo guardar la cita."); }
    finally { setSavingQuote(false); }
  }
  if (error) return <p role="alert" className="text-danger">{error}</p>;
  if (!results) return <Skeleton />;
  if (!results.length) return <Card><p>{t("screens.0")}</p>{courseId && <Link className="text-primary underline" to={`/courses/${encodeURIComponent(courseId)}/complementary`}>{t("screens.1")}</Link>}</Card>;
  const topActivities = results.flatMap(result => result.distributions.filter(row => row.reportUse === "activity_satisfaction" && row.proposal?.percentage != null).map(row => ({ id: `${result.definitionId}-${row.id}`, name: row.text, proposal: row.proposal! }))).sort((a, b) => b.proposal.percentage! - a.proposal.percentage! || a.name.localeCompare(b.name)).slice(0, 5);
  return <div className="space-y-4">{results.map(result => <ComplementResultsView key={result.definitionId} result={result} />)}<Card><h2 className="font-semibold">Actividades mejor valoradas</h2><p className="my-2 text-sm">Hasta cinco actividades con mayor porcentaje favorable; cálculo provisional.</p><Table rows={topActivities} keyExtractor={row => row.id} emptyText="No hay actividades con una escala reconocida y respuestas válidas." columns={[{ key: "name", header: "Actividad" }, { key: "score", header: "Resultado favorable", render: row => `${formatDisplayNumber(row.proposal.percentage!)}% (${row.proposal.favorable}/${row.proposal.total})` }]} /></Card><Card><h2 className="font-semibold">Impact quote</h2><p className="my-2 text-sm">Selecciona una respuesta para el borrador del reporte. El nombre procede del mismo envío; si no está disponible, la cita se guarda sin nombre.</p>{quoteMessage && <p role="status">{quoteMessage}</p>}<Table rows={results.flatMap(result => (result.testimonials ?? []).map(item => ({ ...item, definitionId: result.definitionId })))} keyExtractor={item => `${item.definitionId}-${item.submissionId}-${item.questionId}`} pageSize={10} emptyText="No hay citas disponibles. Configura las preguntas de testimonio y nombre, y vincula respuestas válidas de CQS al curso." columns={[{ key: "text", header: "Respuesta", render: item => <p className="max-w-xl whitespace-pre-wrap">{item.text}</p> }, { key: "name", header: "Nombre", render: item => item.name ?? "Sin nombre" }, { key: "select", header: "", render: item => <Button size="sm" variant="secondary" disabled={savingQuote || completed} onClick={() => void selectQuote(item)}>Usar en el reporte</Button> }]} /></Card><Card><h2 className="font-semibold">{t("screens.2")}</h2><p className="my-2 text-sm">{t("screens.3")}</p>{!instructors.some(item => item.courses.length) && <p>{t("screens.4")}</p>}{instructors.flatMap(item => item.courses.map(course => <section key={item.instructor.id} className="my-4 space-y-2"><h3 className="font-semibold">{item.instructor.name}</h3><p className="text-sm">Respuestas: {course.responses} · Por revisar: {course.needsReview}</p><Table rows={course.questions} keyExtractor={question => question.id} pageSize={10} emptyText={t("screens.5")} columns={[{ key: "text", header: t("screens.6") }, { key: "answered", header: t("screens.7") }, { key: "proposal", header: t("screens.8"), render: question => question.proposal ? question.proposal.percentage === null ? t("screens.10") : `${formatDisplayNumber(question.proposal.percentage)}% (${question.proposal.favorable}/${question.proposal.total}) · Pendiente de aprobación` : t("screens.11") }, { key: "answers", header: t("screens.9"), render: question => question.type === "OPEN_TEXT" ? item.commentsAvailable ? question.comments.join(" · ") || t("screens.12") : t("screens.13") : Object.entries(question.counts).map(([option, count]) => `${option}: ${count}`).join(" · ") || t("screens.10") }]} /></section>))}</Card></div>;
}
