import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { useRef, useState } from "react";
import { Button, TextField } from "@epi/ui";
import type { CategoryDto, SurveySetupDraft } from "@epi/shared";
import { parseAssessmentCsv } from "./assessment-csv";
import { previewAssessmentImport } from "./assessment-import";
import type { ConfigQuestion } from "./instrument-config-table";

export function AssessmentLegacyImport({ draft, questions, categories, disabled, onApply, open, onToggle, onFileLoaded }: { open: boolean; onToggle: () => void; draft: SurveySetupDraft; questions: ConfigQuestion[]; categories: CategoryDto[]; disabled: boolean; onApply: (draft: SurveySetupDraft) => void; onFileLoaded: (name: string | null) => void }) {
  const { t: translateScreen } = useScreenTranslations();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ count: number; omitted: number; warnings: string[]; reviewRows: { id: number; question: string; matchedQuestion: string | null }[]; omittedRows: { id: number; question: string; status: string; subcategory: string | null }[] } | null>(null);
  const sequence = useRef(0);
  async function read(value: File | undefined) {
    const current = ++sequence.current; setError(null); setResult(null);
    if (!value) return;
    try {
      if (!/\.csv$/i.test(value.name)) throw new Error("Selecciona un archivo CSV.");
      if (value.size > 2 * 1024 * 1024) throw new Error("El archivo supera 2 MB.");
      const parsed = parseAssessmentCsv(await value.text());
      if (sequence.current !== current) return;
      const preview = previewAssessmentImport(parsed, { ...draft, questions: [], matrixDefaults: [] }, questions, categories, []);
      const count = preview.draft ? preview.count : 0;
      if (preview.draft) { onApply(preview.draft); onFileLoaded(value.name); }
      setResult({ count, omitted: parsed.columns.length - count, reviewRows: preview.rows.filter(row => row.status === "Lista para cargar; revisar texto diferente"), omittedRows: preview.rows.filter(row => !row.status.startsWith("Lista para cargar") && row.status !== "Configuración coincidente; marcar revisada"), warnings: [...parsed.warnings.map(item => `Columna ${item.column}: ${item.message}`), ...preview.errors.map(item => item.message)] });
    } catch (reason) { if (sequence.current === current) setError(reason instanceof Error ? reason.message : "No se pudo leer el archivo."); }
  }
  return <>
    <Button variant="secondary" onClick={onToggle} aria-expanded={open}>Configurar por formato antiguo</Button>
    {open && <div className="w-full min-w-0 space-y-3 rounded-md border border-gray-200 bg-white p-3">
      <p className="text-sm">Carga un CSV Assessment Results / Answer Key. Las preguntas compatibles reemplazan la configuración en pantalla; el archivo no se modifica y los cambios no se guardan hasta guardar el borrador.</p>
      <TextField label="Archivo Assessment CSV" type="file" accept=".csv,text/csv" disabled={disabled} onChange={event => { const value = event.target.files?.[0]; event.target.value = ""; void read(value); }} />
      {disabled && <p>Selecciona el sitio y espera a que cargue el catálogo de subcategorías.</p>}
      {error && <p role="alert" className="text-danger">{error}</p>}
      {result && <div role="status" className="space-y-1 text-sm">
        <p>{result.count}{translateScreen("interface.extra13")}e{result.omitted ? ` · ${result.omitted} columnas sin aplicar` : ""}.</p>
        {result.count === 0 && <p>{translateScreen("interface.extra14")}</p>}
        {result.omitted > 0 && <p>Las preguntas con coincidencias ambiguas, opciones diferentes o datos incompletos quedaron sin configurar. Puedes revisarlas en el paso 2.</p>}
        {result.reviewRows.length > 0 && <details><summary className="cursor-pointer font-medium">{result.reviewRows.length} preguntas con texto diferente: revisar</summary><ul className="mt-2 list-disc space-y-2 pl-5">{result.reviewRows.map(row => <li key={row.id}><p>CSV: {row.question}</p><p>Formulario: {row.matchedQuestion}</p></li>)}</ul></details>}
        {result.omittedRows.length > 0 && <details><summary className="cursor-pointer font-medium">Ver motivos por pregunta</summary><ul className="mt-2 list-disc space-y-1 pl-5">{result.omittedRows.map(row => <li key={row.id}>{row.question}: {row.status}{row.status === "Subcategoría ausente o ambigua en el catálogo" && row.subcategory ? ` (${row.subcategory})` : ""}.</li>)}</ul></details>}
        <p>La dirección de las escalas se toma del CSV. Las escalas incompletas o incompatibles, las filas de matriz y Post Only requieren revisión. La carga no guarda ni activa el instrumento.</p>
        {result.warnings.map((warning, index) => <p key={index} className="text-amber-700">{warning}</p>)}
      </div>}
    </div>}
  </>;
}
