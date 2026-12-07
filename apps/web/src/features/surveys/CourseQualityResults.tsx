import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, Skeleton } from "@epi/ui";
import type { CourseComplementResultsDto } from "@epi/shared";
import { surveyApi } from "./api";
import { ComplementResultsView } from "./ComplementaryInstrumentsPage";

export function CourseQualityResults({ courseId }: { courseId: string | undefined }) {
  const [results, setResults] = useState<CourseComplementResultsDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true; setResults(null); setError(null);
    if (!courseId) { setResults([]); return; }
    void surveyApi.courseEdition(courseId).then(detail => Promise.all(detail.instruments.filter(item => item.kind === "CQS" && item.linked).map(item => surveyApi.courseComplementResults(courseId, item.id))))
      .then(rows => { if (active) setResults(rows); }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "No se pudieron cargar los resultados de calidad."); });
    return () => { active = false; };
  }, [courseId]);
  if (error) return <p role="alert" className="text-danger">{error}</p>;
  if (!results) return <Skeleton />;
  if (!results.length) return <Card><p>No hay un instrumento de calidad vinculado a este curso.</p>{courseId && <Link className="text-primary underline" to={`/courses/${encodeURIComponent(courseId)}/complementary`}>Gestionar instrumentos complementarios</Link>}</Card>;
  return <div className="space-y-4"><p>Se muestran las preguntas generales del curso. Los resultados por instructor se consultan en Instructores.</p>{results.map(result => <ComplementResultsView key={result.definitionId} result={result} />)}</div>;
}
