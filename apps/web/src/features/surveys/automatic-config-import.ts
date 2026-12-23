import type { CategoryDto, SurveySetupDraft } from "@epi/shared";
import { previewInstrumentTable, type ConfigQuestion, type ConfigRow } from "./instrument-config-table";

type FileRows = { questions: ConfigRow[]; scores?: ConfigRow[]; scoreError?: string };

export function automaticConfigImport(file: FileRows, draft: SurveySetupDraft, questions: ConfigQuestion[], categories: CategoryDto[]) {
  let rows = file.questions;
  const cqsFile = rows.some(row => Object.prototype.hasOwnProperty.call(row, "Asignación CQS") || Object.prototype.hasOwnProperty.call(row, "Uso en reporte CQS"));
  if (cqsFile && draft.instrumentKind && draft.instrumentKind !== "CQS") return { draft: null, count: 0, omitted: file.questions.length, warnings: ["El archivo corresponde a CQS. Selecciona el tipo CQS antes de importarlo."] };
  const importDraft = cqsFile && !draft.instrumentKind ? { ...draft, instrumentKind: "CQS" as const } : draft;
  let scores = importDraft.instrumentKind === "CQS" ? [] : file.scores;
  const warnings: string[] = [];
  const cqsHasAssignments = importDraft.instrumentKind === "CQS" && file.questions.some(row => row["Asignación CQS"]?.trim() || row["Uso en reporte CQS"]?.trim() || ["sí", "si", "true"].includes((row["Autodetección instructor revisada"] ?? "").trim().toLocaleLowerCase("es")));
  if (importDraft.instrumentKind === "CQS" && !cqsHasAssignments) warnings.push("Este archivo no contiene las asignaciones de CQS. Revisa el grupo, instructores y usos del reporte en el paso 2; los archivos antiguos no guardaban estos datos.");
  if (file.scoreError) { warnings.push(`No se cargaron las ponderaciones: ${file.scoreError}`); scores = []; }
  let result = previewInstrumentTable(rows, importDraft, questions, categories, scores);
  if (result.errors.length && scores?.length) {
    const withoutScores = previewInstrumentTable(rows, importDraft, questions, categories, []);
    if (withoutScores.errors.length < result.errors.length) {
      warnings.push("No se cargaron las ponderaciones del archivo; revísalas en el asistente.");
      scores = [];
      result = withoutScores;
    }
  }
  while (result.errors.length && rows.length && !cqsHasAssignments) {
    const invalid = new Set(result.errors.map(item => item.row - 2).filter(index => index >= 0 && index < rows.length));
    if (!invalid.size) break;
    warnings.push(`${invalid.size} filas contienen datos que requieren revisión.`);
    rows = rows.filter((_, index) => !invalid.has(index));
    if (!rows.length) break;
    result = previewInstrumentTable(rows, importDraft, questions, categories, scores?.filter(score => rows.some(row => row.Pregunta === score.Pregunta && row["Sección"] === score["Sección"])));
  }
  return {
    draft: result.draft,
    count: result.draft ? result.questionCount : 0,
    omitted: file.questions.length - (result.draft ? result.questionCount : 0),
    warnings: [...new Set([...warnings, ...result.matches.filter(item => item.status !== "Compatible").map(item => `${item.question}: ${item.detail}`), ...(!result.draft ? result.errors.map(item => item.message) : [])])],
  };
}
