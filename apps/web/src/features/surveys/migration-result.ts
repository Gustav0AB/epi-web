import type { AssistantMigrationProgress } from "@epi/shared";

export function migrationResult(result: { total: number; updated: number; pending: number; errors: number; skipped: number }) {
  const changes = result.updated + result.pending;
  const message = `Respuestas nuevas o modificadas: ${changes}. Revisadas: ${result.total}.`;
  const detail = ` Sin cambios o protegidas: ${result.skipped}. Pendientes de configuración: ${result.pending}. Errores: ${result.errors}.`;
  return { message: message + detail, retry: result.errors > 0 };
}

export function migrationProgress(progress: AssistantMigrationProgress) {
  const running = progress.status === "RUNNING";
  const message = running && progress.phase === "DOWNLOADING"
    ? `Se están descargando las respuestas… ${progress.total} recibidas.`
    : running
    ? `Se están actualizando las encuestas… ${progress.updated + progress.pending + progress.errors + progress.skipped} de ${progress.total} revisadas.`
    : progress.status === "FINISHED" ? migrationResult(progress).message
    : progress.status === "INTERRUPTED" ? `La migración se interrumpió. Puedes retomarla conservando las respuestas ya actualizadas.${(progress.autoAttempts ?? 0) >= 5 ? " Se agotaron los cinco reintentos automáticos; reintenta manualmente cuando se haya corregido el problema." : ""}`
    : "Puedes migrar las respuestas de este instrumento sin volver a asociarlo.";
  const review = progress.unlinkedCqs !== undefined && !running ? ` Respuestas de calidad sin curso: ${progress.unlinkedCqs}; revisa las coincidencias pendientes en Cursos.` : "";
  return { definitionId: progress.definitionId, running, retry: !running, message: message + review };
}
