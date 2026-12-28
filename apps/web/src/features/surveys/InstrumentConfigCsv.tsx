import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { InstrumentConfigDownload } from "./InstrumentConfigDownload";
import { useRef, useState } from "react";
import type { SurveySetupDraft, CategoryDto, SiteDto } from "@epi/shared";
import { Button, Dropdown, Table, TextField } from "@epi/ui";
import { surveyApi } from "./api";
import { AssessmentLegacyImport } from "./AssessmentLegacyImport";
import { prefillPreview } from "./instrument-prefill";
import { previewInstrumentConfigCsv } from "./instrument-config-csv";
import { readInstrumentTableCsv, type ConfigQuestion } from "./instrument-config-table";
import { automaticConfigImport } from "./automatic-config-import";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";

export function InstrumentConfigCsv({ formId, draft, questions, sourceQuestions, categories, sites, protectedIds = [], catalogReady = true, onApply, importedFileName, onFileLoaded }: { formId: string; draft: SurveySetupDraft; questions: ConfigQuestion[]; sourceQuestions: ConfigQuestion[]; categories: CategoryDto[]; sites: SiteDto[]; protectedIds?: string[]; catalogReady?: boolean; onApply: (draft: SurveySetupDraft) => void; importedFileName: string | null; onFileLoaded: (name: string | null) => void }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const [panel, setPanel] = useState<"file" | "source" | "legacy" | null>(null);
  const open = panel === "file";
  const sourceOpen = panel === "source";
  const [sources, setSources] = useState<{ id: string; title: string; rows: ReturnType<typeof prefillPreview> }[]>([]);
  const [sourceId, setSourceId] = useState("");
  const [importResult, setImportResult] = useState<{ count: number; omitted: number; warnings: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState(false);
  const sequence = useRef(0);
  async function findSources() {
    setBusy(true); setError(null); setPanel("source"); setSources([]); setSourceId("");
    try {
      const definitions = (await surveyApi.definitions()).filter(item => item.jotformFormId !== formId);
      const results = await Promise.all(definitions.map(async definition => {
        const data = await surveyApi.reusableConfiguration(definition.id);
        const preview = prefillPreview(draft, questions, categories, data, protectedIds);
        return { id: definition.id, title: `${definition.title} · v${definition.version}${definition.configurationVersion === 4 ? "" : " · versión anterior"}`, rows: definition.configurationVersion === 4 ? preview : { ...preview, draft: null, errors: ["La configuración anterior requiere revisión manual antes de reutilizarse."] } };
      }));
      setSources(results.sort((a, b) => b.rows.count - a.rows.count));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudieron buscar instrumentos"); }
    finally { setBusy(false); }
  }
  const source = sources.find(item => item.id === sourceId);
  async function read(file: File | undefined) {
    const current = ++sequence.current;
    setImportResult(null); setError(null); setApplied(false);
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 2 * 1024 * 1024) throw Error("El archivo supera 2 MB");
      const cleanDraft = { ...draft, questions: [], matrixDefaults: [], ...(draft.instrumentKind === "CQS" ? { cqsMapping: { groupQuestion: "", participantTypeQuestion: "", instructors: [], courseQuestions: [], professionalDevelopmentQuestions: [], reportUses: [] } } : {}) };
      let result: { draft: SurveySetupDraft | null; count: number; omitted: number; warnings: string[] };
      if (/\.xlsx$/i.test(file.name)) {
        const { readInstrumentWorkbook } = await import("./instrument-config-workbook");
        const imported = await readInstrumentWorkbook(await file.arrayBuffer());
        result = automaticConfigImport(imported, cleanDraft, sourceQuestions, categories);
      } else if (/\.csv$/i.test(file.name)) {
        const text = await file.text();
        if (!text.trim()) throw Error("El archivo está vacío");
        if (text.replace(/^\uFEFF/, "").startsWith("tipo,formulario,")) {
          const parsed = previewInstrumentConfigCsv(text, formId, cleanDraft, sourceQuestions, categories, sites);
          result = { draft: parsed.draft, count: parsed.draft ? parsed.questionCount : 0, omitted: 0, warnings: parsed.errors.map(item => item.message) };
        } else result = automaticConfigImport({ questions: readInstrumentTableCsv(text) }, cleanDraft, sourceQuestions, categories);
      } else throw Error("Usa un archivo .xlsx o .csv");
      if (current !== sequence.current) return;
      if (result.draft) { onApply({ ...result.draft, questions: (result.draft.questions ?? []).map(question => ({ ...question, setupReviewed: false })) }); onFileLoaded(file.name); setApplied(true); }
      setImportResult({ count: result.count, omitted: result.omitted, warnings: result.warnings });
    } catch (error) { if (current === sequence.current) setError(error instanceof Error ? error.message : "No se pudo leer el archivo"); }
    finally { if (current === sequence.current) setBusy(false); }
  }
  return <section aria-label={sgeTranslate("languageAudit.267")} className="min-w-0 space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-4 shadow-sm">
    <h3 className="text-sm font-semibold text-gray-900">{translateScreen("results.extra41")}</h3>
    <div className="flex flex-wrap items-start gap-3">
    <Button variant="secondary" onClick={() => setPanel(value => value === "file" ? null : "file")} aria-expanded={open}>{sgeTranslate("languageAudit.268")}</Button>
    <Button variant="secondary" disabled={busy || !draft.siteId || !catalogReady} aria-expanded={sourceOpen} onClick={() => sourceOpen ? setPanel(null) : void findSources()}>{sgeTranslate("languageAudit.269")}</Button>
    <AssessmentLegacyImport open={panel === "legacy"} onToggle={() => setPanel(value => value === "legacy" ? null : "legacy")} draft={draft} questions={sourceQuestions} categories={categories} disabled={busy || !draft.siteId || !catalogReady || !!importedFileName} onApply={value => onApply({ ...value, questions: (value.questions ?? []).map(question => ({ ...question, setupReviewed: false })) })} onFileLoaded={onFileLoaded} />
    </div>
      {importedFileName && <div className="flex items-center gap-3"><p>{sgeTranslate("languageAudit.270")}{" "}<strong>{importedFileName}</strong></p><Button variant="secondary" onClick={() => { if (window.confirm("Se borrará la configuración de preguntas y ponderaciones cargada en el asistente. ¿Continuar?")) { onApply({ ...draft, questions: [], matrixDefaults: [], analysisWeights: [] }); onFileLoaded(null); setImportResult(null); setApplied(false); } }}>{sgeTranslate("languageAudit.271")}</Button></div>}
    {sourceOpen && <div className="space-y-2"><p className="text-sm">{translateScreen("results.extra42")}</p><Dropdown label={sgeTranslate("languageAudit.272")} value={sourceId} options={[{ value: "", label: translateScreen("screens.34") }, ...sources.map(item => ({ value: item.id, label: `${item.title} · ${item.rows.count}/${item.rows.total} coincidencias` }))]} onChange={setSourceId} />{!busy && !sources.length && <p>{translateScreen("results.extra43")}</p>}{source && <><Table rows={source.rows.matches} pageSize={10} keyExtractor={row => row.externalId} columns={[{ key: "text", header: translateScreen("jotformCatalog.question") }, { key: "status", header: translateScreen("surveySetup.csvResult") }]} />{source.rows.errors.map((message, i) => <p role="alert" key={i}>{message}</p>)}<Button disabled={!source.rows.draft} onClick={() => { if (source.rows.draft) { onApply(source.rows.draft); setPanel(null); setSources([]); setApplied(true); } }}>{translateScreen("interface.extra7")} {source.rows.count}{" "}{sgeTranslate("languageAudit.273")}</Button></>}</div>}
    {error && !open && <p role="alert" className="text-danger">{error}</p>}
    {open && <>
      <p className="text-sm">{translateScreen("results.extra44")}</p>
      <p className="text-sm">{translateScreen("results.extra45")}</p>
      <InstrumentConfigDownload blank draft={draft} questions={questions} categories={categories} siteName={sites.find(site => site.id === draft.siteId)?.name ?? "sitio"} disabled={busy || !draft.siteId || !catalogReady} />
      <p className="text-sm">{translateScreen("results.extra46")}</p>

      <TextField label={sgeTranslate("languageAudit.274")} type="file" accept=".xlsx,.csv" disabled={busy || !draft.siteId || !catalogReady || !!importedFileName} onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; void read(file); }} />
      <p className="text-sm">{translateScreen("results.extra47")}</p>
      <p className="text-sm">{translateScreen("results.extra48")}</p>
      {error && <p role="alert" className="text-danger">{error}</p>}
      {busy && <p role="status">{sgeTranslate("languageAudit.275")}</p>}
      {!draft.siteId && <p>{translateScreen("results.extra49")}</p>}
      {draft.siteId && !catalogReady && <p role="status">{translateScreen("results.extra50")}</p>}
      {importResult && <div role="status" className="space-y-1 text-sm">
        <p>{importResult.count}{translateScreen("interface.extra13")}e{importResult.omitted ? ` · ${importResult.omitted} filas omitidas` : ""}.</p>
        {importResult.count === 0 && <p>{translateScreen("interface.extra14")}</p>}
        {importResult.omitted > 0 && <p>{translateScreen("results.extra51")}</p>}
        {importResult.warnings.map((warning, index) => <p key={index} className="text-amber-700">{warning}</p>)}
      </div>}
      {applied && <p role="status">{translateScreen("results.extra52")}</p>}
    </>}
  </section>;
}
