import type { CategoryDto, SurveySetupDraft } from "@epi/shared";
import { previewInstrumentTable, type ConfigQuestion, type ConfigRow } from "./instrument-config-table";

type FileRows = { questions: ConfigRow[]; scores?: ConfigRow[]; scoreError?: string };

export function automaticConfigImport(file: FileRows, draft: SurveySetupDraft, questions: ConfigQuestion[], categories: CategoryDto[]) {
  let rows = file.questions;
  let scores = file.scores;
  const warnings: string[] = [];
  if (file.scoreError) { warnings.push(`No se cargaron las ponderaciones: ${file.scoreError}`); scores = []; }
  let result = previewInstrumentTable(rows, draft, questions, categories, scores);
  if (result.errors.length && scores?.length) {
    const withoutScores = previewInstrumentTable(rows, draft, questions, categories, []);
    if (withoutScores.errors.length < result.errors.length) {
      warnings.push("No se cargaron las ponderaciones del archivo; revísalas en el asistente.");
      scores = [];
      result = withoutScores;
    }
  }
  while (result.errors.length && rows.length) {
    const invalid = new Set(result.errors.map(item => item.row - 2).filter(index => index >= 0 && index < rows.length));
    if (!invalid.size) break;
    warnings.push(`${invalid.size} filas contienen datos que requieren revisión.`);
    rows = rows.filter((_, index) => !invalid.has(index));
    if (!rows.length) break;
    result = previewInstrumentTable(rows, draft, questions, categories, scores?.filter(score => rows.some(row => row.Pregunta === score.Pregunta && row["Sección"] === score["Sección"])));
  }
  return {
    draft: result.draft,
    count: result.draft ? result.questionCount : 0,
    omitted: file.questions.length - (result.draft ? result.questionCount : 0),
    warnings: [...new Set([...warnings, ...(!result.draft ? result.errors.map(item => item.message) : [])])],
  };
}
