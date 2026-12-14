import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, Skeleton, Table } from "@epi/ui";
import type { CourseComplementResultsDto } from "@epi/shared";
import { surveyApi } from "./api";
import { apiClient } from "../../lib/api-client";
import { formatDisplayNumber } from "../../shared/format-number";
import { ComplementResultsView } from "./ComplementaryInstrumentsPage";

type Instructor = { id: string; name: string; courses: { id: string }[] };
type InstructorResult = { instructor: { id: string; name: string }; commentsAvailable: boolean; courses: { courseId: string; responses: number; needsReview: number; questions: { id: string; text: string; answered: number; type: string; counts: Record<string, number>; comments: string[]; proposal: { percentage: number | null; favorable: number; total: number; rule: string } | null }[] }[] };

export function CourseQualityResults({ courseId }: { courseId: string | undefined }) {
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
  if (error) return <p role="alert" className="text-danger">{error}</p>;
  if (!results) return <Skeleton />;
  if (!results.length) return <Card><p>No hay un instrumento de calidad vinculado a este curso.</p>{courseId && <Link className="text-primary underline" to={`/courses/${encodeURIComponent(courseId)}/complementary`}>Gestionar instrumentos complementarios</Link>}</Card>;
  return <div className="space-y-4">{results.map(result => <ComplementResultsView key={result.definitionId} result={result} />)}<Card><h2 className="font-semibold">Resultados por instructor</h2><p className="my-2 text-sm">Se muestran respuestas de nombres confirmados para este curso. Las fórmulas de satisfacción son provisionales.</p>{!instructors.some(item => item.courses.length) && <p>No hay resultados con nombres confirmados. Puedes revisar las asociaciones en Instructores.</p>}{instructors.flatMap(item => item.courses.map(course => <section key={item.instructor.id} className="my-4 space-y-2"><h3 className="font-semibold">{item.instructor.name}</h3><p className="text-sm">Respuestas: {course.responses} · Por revisar: {course.needsReview}</p><Table rows={course.questions} keyExtractor={question => question.id} pageSize={10} emptyText="Sin respuestas válidas." columns={[{ key: "text", header: "Pregunta" }, { key: "answered", header: "Contestadas" }, { key: "proposal", header: "Satisfacción propuesta", render: question => question.proposal ? question.proposal.percentage === null ? "Sin respuestas válidas" : `${formatDisplayNumber(question.proposal.percentage)}% (${question.proposal.favorable}/${question.proposal.total}) · Pendiente de aprobación` : "No disponible" }, { key: "answers", header: "Respuestas", render: question => question.type === "OPEN_TEXT" ? item.commentsAvailable ? question.comments.join(" · ") || "Sin comentarios" : "Comentarios disponibles para administradores" : Object.entries(question.counts).map(([option, count]) => `${option}: ${count}`).join(" · ") || "Sin respuestas válidas" }]} /></section>))}</Card></div>;
}
