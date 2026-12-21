import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Modal } from "@epi/ui";
import { migrationResult, migrationProgress } from "../features/surveys/migration-result";

describe("assistant fixes", () => {
  it("reports only new or changed answers and distinguishes protected or unchanged ones", () => {
    const result = migrationResult({ total: 10, updated: 2, pending: 1, errors: 0, skipped: 7 });
    expect(result.message).toContain("Respuestas nuevas o modificadas: 3");
    expect(result.message).toContain("Sin cambios o protegidas: 7");
    expect(result.retry).toBe(false);
    expect(migrationResult({ total: 4, updated: 0, pending: 0, errors: 0, skipped: 4 }).message).toContain("Respuestas nuevas o modificadas: 0");
    expect(migrationResult({ total: 1, updated: 0, pending: 0, errors: 1, skipped: 0 }).retry).toBe(true);
  });
  it("limits the assistant dialog to 60rem while retaining responsive width", () => {
    const markup = renderToStaticMarkup(<Modal open onClose={() => {}} width="60rem" title="Asistente">Contenido</Modal>);
    expect(markup).toContain("max-width:60rem");
    expect(markup).toContain("w-full");
    expect(markup).toContain('role="dialog"');
  });
});

it("recovers persisted migration progress and permits retry only after the worker stops", () => {
  const progress = { definitionId: "definition", status: "RUNNING", total: 8, updated: 2, pending: 1, errors: 1, skipped: 1 };
  expect(migrationProgress({ ...progress, phase: "DOWNLOADING" })).toMatchObject({ running: true, retry: false, message: expect.stringContaining("8 recibidas") });
  expect(migrationProgress(progress)).toMatchObject({ running: true, retry: false, message: expect.stringContaining("5 de 8 revisadas") });
  expect(migrationProgress({ ...progress, status: "INTERRUPTED" })).toMatchObject({ running: false, retry: true, message: expect.stringContaining("se interrumpió") });
  expect(migrationProgress({ ...progress, status: "FINISHED" }).message).toContain("Respuestas nuevas o modificadas: 3");
  expect(migrationProgress({ ...progress, status: "INTERRUPTED", autoAttempts: 5 }).message).toContain("Se agotaron los cinco reintentos");
  expect(migrationProgress({ ...progress, status: "IDLE" }).message).toContain("sin volver a asociarlo");
});
