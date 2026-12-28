import { applyWeightedScoring } from "./apply-weighted-scoring";
import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { cqsMappingIssues, cqsReportRuleIssues, type CqsMapping } from "@epi/shared";
import { CqsMappingEditor, emptyCqsMapping } from "./CqsMappingEditor";
import { Skeleton } from "@epi/ui";
import { CourseVersionPreview } from "./CourseVersionPreview";
import { jotformDisplayText } from "./jotform-display";
import { SetupSubcategoryOther } from "./SetupSubcategoryOther";
import { applyBulkEdits, toggleVisibleQuestions } from "./setup-bulk-edit";
import { SurveySetupReview } from "./SurveySetupReview";
import { InstrumentConfigDownload } from "./InstrumentConfigDownload";
import { InstrumentConfigCsv } from "./InstrumentConfigCsv";
import { AnalysisWeightsSummary, SetupAnalysisScoring } from "./SetupAnalysisScoring";
import { learningContextIssues, configuredForAnalysis, instrumentQuestion, individualMatrixQuestions, preserveOpenQuestion, questionSection, configurationChanges, type MatrixDefaults, assistantScoringReady, questionClassification, canConfigureAnalysis, questionCatalogIssue, analysisWeightsReady, type AnalysisWeights } from "@epi/shared";
import { QuestionVisibilityRules } from "./QuestionVisibilityRules";
import { migrationResult, migrationProgress } from "./migration-result";
import { shouldSaveSetupDraft, canContinueSetup, setupStepNumber, incompleteQuestionMoment, invalidQuestionFilter, questionSetupIssue, inheritActiveQuestionReview, questionSetupStatus, setQuestionSetupReview, type SetupStep } from "./setup-steps";
import { subcategoryChoices } from "./category-options";
import { SurveySetupQuestionSchema, QUESTION_ROLES, QUESTION_TYPES, type SurveySetupQuestion, type SurveySetupDraft } from "@epi/shared";
import { useContext, useEffect, useRef, useState } from "react";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import { Menu, MenuItem } from "@mui/material";
import { UNSAFE_DataRouterContext, useBlocker } from "react-router-dom";
import type { JotformLabelDto, CategoryDto, SurveySetupDto, FormQuestionsPreviewDto, JotformAccountDto, JotformFormDto, JotformFormsPage, SiteDto } from "@epi/shared";
import { Badge, Button, Card, Dropdown, Label, Modal, Pagination, Table, TextField } from "@epi/ui";
import type { Column } from "@epi/ui";
import { surveyApi } from "./api";
import { useI18n } from "../../lib/i18n";

export function UnsavedNavigationGuard({ enabled }: { enabled: boolean }) {
  const { t: translateScreen } = useScreenTranslations();
  const blocker = useBlocker(({ currentLocation, nextLocation }) => enabled && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search));
  return <Modal open={blocker.state === "blocked"} title={translateScreen("interface.extra35")} onClose={() => blocker.reset?.()} footer={<><Button variant="secondary" onClick={() => blocker.reset?.()}>{translateScreen("interface.extra36")}</Button><Button onClick={() => blocker.proceed?.()}>{translateScreen("interface.extra37")}</Button></>}>
    <p>{translateScreen("interface.extra38")}</p>
  </Modal>;
}

export function editableDraft(draft: SurveySetupDraft) {
  return JSON.stringify({ siteId: draft.siteId ?? "", type: draft.type, programName: draft.programName ?? (draft.type === "LOCAL" ? "Local" : draft.type === "VISITING" ? "Visiting" : "Otro"), instrumentKind: draft.instrumentKind ?? "", activityName: draft.activityName, activityType: draft.activityType ?? "", description: draft.description ?? "", questions: (draft.questions ?? []).map(question => question.role === "FILTER" ? { ...question, role: "INFORMATIONAL", isFilter: true } : question), analysisWeights: draft.analysisWeights ?? [], matrixDefaults: draft.matrixDefaults ?? [], cqsMapping: draft.cqsMapping ?? null });
}

export function JotformFormsCatalog({ onRegistered, configureFormId, onViewChange }: { onRegistered: () => void; configureFormId?: string | undefined; onViewChange?: (configuring: boolean) => void }) {
  const { t: translateScreen } = useScreenTranslations();
  const { t, lang } = useI18n();
  const dataRouter = useContext(UNSAFE_DataRouterContext);
  const [result, setResult] = useState<JotformFormsPage>({ forms: [], meta: { total: 0, page: 1, pageSize: 5, totalPages: 0 } });
  const [accounts, setAccounts] = useState<JotformAccountDto[]>([]);
  const [labels, setLabels] = useState<JotformLabelDto[]>([]);
  const [labelFilter, setLabelFilter] = useState("");
  const [courseVersionForm, setCourseVersionForm] = useState<string | null>(null);
  const [formMenu, setFormMenu] = useState<{ anchor: HTMLElement; form: JotformFormDto } | null>(null);
  const [labelsError, setLabelsError] = useState<string | null>(null);
  const [accountId, setAccountId] = useState("");
  const [registrationFilter, setRegistrationFilter] = useState("");
  const [search, setSearch] = useState("");
  const [showStepErrors, setShowStepErrors] = useState(false);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [reprocessingForm, setReprocessingForm] = useState<string | null>(null);
  const [progressForm, setProgressForm] = useState<string | null>(null);
  const [versionProgress, setVersionProgress] = useState<Awaited<ReturnType<typeof surveyApi.reprocessVersionsProgress>>>(null);
  const [progressError, setProgressError] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [target, setTarget] = useState<JotformFormDto | null>(null);
  const [preview, setPreview] = useState<FormQuestionsPreviewDto | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewRevision, setPreviewRevision] = useState(0);
  const [step, setStep] = useState<SetupStep>(1);
  const resumePending = useRef(false);
  const [sectionFilter, setSectionFilter] = useState("");
  const [questionSearch, setQuestionSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [openQuestionIds, setOpenQuestionIds] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [subcategoryFilter, setSubcategoryFilter] = useState("");
  const [importedFileName, setImportedFileName] = useState<string | null>(null);
  const [newSubcategoryFor, setNewSubcategoryFor] = useState<string | null>(null);
  const [selectedQuestions, setSelectedQuestions] = useState<string[]>([]);
  const [bulkRole, setBulkRole] = useState("");
  const [bulkType, setBulkType] = useState("");
  const [bulkCategory, setBulkCategory] = useState("");
  const [bulkReview, setBulkReview] = useState("");
  const [bulkEditor, setBulkEditor] = useState(false);
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);
  const [bulkOutcome, setBulkOutcome] = useState<{ id: string; text: string; status: string }[]>([]);
  const [scoringTarget, setScoringTarget] = useState<{ id: string; request: number } | null>(null);
  const stepHeading = useRef<HTMLDivElement>(null);
  useEffect(() => { setSectionFilter(""); setStatusFilter("all"); setCategoryFilter(""); setSubcategoryFilter(""); setQuestionSearch(""); setOpenQuestionIds([]); setSelectedQuestions([]); setBulkRole(""); setBulkType(""); setBulkCategory(""); setBulkReview(""); setBulkEditor(false); setBulkConfirm(false); setBulkMessage(null); setBulkOutcome([]); setNewSubcategoryFor(null); setImportedFileName(null); }, [target]);
  useEffect(() => { if (target && !scoringTarget) stepHeading.current?.focus(); }, [step, target]);
  useEffect(() => { if (step !== 4) setScoringTarget(null); }, [step]);
  useEffect(() => { onViewChange?.(target !== null); }, [target, onViewChange]);
  const [siteId, setSiteId] = useState("");
  const [categoryCatalog, setCategoryCatalog] = useState<{ organizationId: string | null; items: CategoryDto[]; loading: boolean; error: string | null }>({ organizationId: null, items: [], loading: false, error: null });
  const [categoryReload, setCategoryReload] = useState(0);
  const organizationId = sites.find((site) => site.id === siteId)?.organizationId ?? null;
  const subcategories = subcategoryChoices(categoryCatalog.items, organizationId);
  const categoriesLoading = !!target && !!organizationId && (categoryCatalog.organizationId !== organizationId || categoryCatalog.loading);
  const categoryError = categoryCatalog.organizationId === organizationId ? categoryCatalog.error : null;
  const [type, setType] = useState<"LOCAL" | "VISITING" | "OTHER">("LOCAL");
  const [setup, setSetup] = useState<SurveySetupDto | null>(null);
  const [description, setDescription] = useState("");
  const [programName, setProgramName] = useState("");
  const [cqsMapping, setCqsMapping] = useState<CqsMapping>(emptyCqsMapping);
  const [instrumentKind, setInstrumentKind] = useState<"LEARNING" | "FOLLOW_UP" | "CQS" | "">("");
  const [migration, setMigration] = useState<{ definitionId: string; running: boolean; message: string; retry: boolean } | null>(null);
  const [migrationAutoSync, setMigrationAutoSync] = useState(false);
  const [migrationFormId, setMigrationFormId] = useState<string | null>(null);
  const submitting = useRef(false);
  const savedDraft = useRef<string | null>(null);
  const hasStoredDraft = useRef(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const selectedSite = sites.find(site => site.id === siteId);
  const kindOptions = [{ value: "", label: t("i18nPass.selecciona_el_tipo_de_instrumento_81") }, { value: "LEARNING", label: translateScreen("review.learning") }, { value: "FOLLOW_UP", label: t("i18nPass.evaluacion_de_seguimiento_82") }, { value: "CQS", label: "CQS" }];
  const [instrumentName, setInstrumentName] = useState("");
  const [activityType, setActivityType] = useState("");
  const [activityName, setActivityName] = useState("");
  const [matrixDefaults, setMatrixDefaults] = useState<MatrixDefaults>([]);
  const [questionEdits, setQuestionEdits] = useState<SurveySetupQuestion[]>([]);
  const [analysisWeights, setAnalysisWeights] = useState<AnalysisWeights>([]);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupReload, setSetupReload] = useState(0);
  const [savedMessage, setSavedMessage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLabels([]);
    setLabelsError(null);
    if (accountId) void surveyApi.jotformLabels(accountId).then(data => { if (active) setLabels(data); }).catch((error: unknown) => { if (active) setLabelsError(error instanceof Error ? error.message : t("common.genericError")); });
    return () => { active = false; };
  }, [accountId, revision]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    void surveyApi.jotformForms({ ...(registrationFilter ? { registered: registrationFilter as "true" | "false" | "draft" } : {}), ...(accountId ? { accountId } : {}), ...(search.trim() ? { search: search.trim() } : {}), page, ...(labelFilter === "none" ? { withoutLabels: "true" as const } : labelFilter ? { labelId: labelFilter.slice(6) } : {}) })
      .then((data) => { if (!cancelled) setResult(data); })
      .catch((err: unknown) => { if (!cancelled) setLoadError(err instanceof Error ? err.message : t("jotformCatalog.loadError")); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [accountId, page, revision, labelFilter, registrationFilter, search]);

  useEffect(() => {
    let cancelled = false;
    setOptionsError(null);
    void Promise.all([surveyApi.jotformAccounts(), surveyApi.sites()])
      .then(([nextAccounts, nextSites]) => { if (!cancelled) { setAccounts(nextAccounts); setSites(nextSites); } })
      .catch((err: unknown) => { if (!cancelled) setOptionsError(err instanceof Error ? err.message : t("jotformCatalog.loadError")); });
    return () => { cancelled = true; };
  }, [revision]);

  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    setPreview(null);
    setPreviewError(null);
    void surveyApi.previewFormQuestions(target.id)
      .then((data) => { if (!cancelled) setPreview(data); })
      .catch((err: unknown) => { if (!cancelled) setPreviewError(err instanceof Error ? err.message : t("jotformCatalog.previewError")); });
    return () => { cancelled = true; };
  }, [target, previewRevision]);

  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    setSetup(null);
    setSetupError(null);
    void surveyApi.formSetup(target.id).then((data) => {
      if (cancelled) return;
      savedDraft.current = editableDraft(data.draft);
      setSetup(data); setSiteId(data.draft.siteId ?? ""); setType(data.draft.type);
      setDescription(data.draft.description ?? ""); setProgramName(data.draft.programName ?? (data.draft.type === "LOCAL" ? "Local" : data.draft.type === "VISITING" ? "Visiting" : "Otro")); setInstrumentKind(data.draft.instrumentKind ?? "");
      setInstrumentName(target.title); setActivityName(data.draft.activityName); setActivityType(data.draft.activityType ?? "");
      setQuestionEdits((data.draft.questions ?? []).map(question => question.role === "FILTER" ? { ...question, role: "INFORMATIONAL", isFilter: true } : question));
      setAnalysisWeights(data.draft.analysisWeights ?? []);
      setCqsMapping(data.draft.cqsMapping ?? emptyCqsMapping());
      setMatrixDefaults(data.draft.matrixDefaults ?? []);
    }).catch((err: unknown) => { if (!cancelled) setSetupError(err instanceof Error ? err.message : t("jotformCatalog.loadError")); });
    return () => { cancelled = true; };
  }, [target, setupReload]);

  useEffect(() => {
    if (!target || !organizationId) {
      setCategoryCatalog({ organizationId: null, items: [], loading: false, error: null });
      return;
    }
    let cancelled = false;
    setCategoryCatalog({ organizationId, items: [], loading: true, error: null });
    void surveyApi.categories(organizationId, siteId).then((items) => {
      if (!cancelled) setCategoryCatalog({ organizationId, items, loading: false, error: null });
    }).catch((err: unknown) => {
      if (!cancelled) setCategoryCatalog({ organizationId, items: [], loading: false, error: err instanceof Error ? err.message : t("jotformCatalog.loadError") });
    });
    return () => { cancelled = true; };
  }, [target, organizationId, siteId, categoryReload]);

  useEffect(() => {
    if (!configureFormId) return;
    let cancelled = false;
    void surveyApi.formSetup(configureFormId).then(data => {
      if (!cancelled) openModal({ id: configureFormId, title: data.draft.instrumentName, registered: true, status: "ENABLED", syncedAt: new Date().toISOString(), createdAt: null, updatedAt: null, submissionCount: null, lastSubmission: null, url: null, labelIds: [], accountName: null });
    }).catch(error => { if (!cancelled) setLoadError(error instanceof Error ? error.message : "No se pudo abrir el instrumento"); });
    return () => { cancelled = true; };
  }, [configureFormId]);

  const currentDraft = setup && target ? { ...setup.draft, configurationMode: "instrument" as const, matrixDefaults, analysisWeights, ...(instrumentKind === "CQS" ? { cqsMapping } : {}), siteId: siteId || null, type, programName, ...(instrumentKind ? { instrumentKind } : { instrumentKind: undefined }), instrumentName: target.title, activityName, activityType, description, questions: questionEdits } : null;
  const dirty = !!currentDraft && savedDraft.current !== editableDraft(currentDraft);

  useEffect(() => {
    if (!target || !dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const warnLink = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
      const link = event.target.closest("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target && link.target !== "_self" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname && url.search === window.location.search) return;
      if (!window.confirm("Tienes cambios sin guardar. ¿Quieres salir y descartarlos?")) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", warn);
    if (!dataRouter) document.addEventListener("click", warnLink, true);
    return () => { window.removeEventListener("beforeunload", warn); if (!dataRouter) document.removeEventListener("click", warnLink, true); };
  }, [target, dirty, dataRouter]);

  async function persistDraft() {
    if (!target || !setup) throw new Error("La configuración no está disponible.");
    const saved = await surveyApi.saveFormSetup(target.id, {
      revision: setup.revision,
      draft: { baseDefinitionId: setup.draft.baseDefinitionId, configurationMode: "instrument", matrixDefaults: [], scoringWeightsVersion: 4 as const, analysisWeights, ...(instrumentKind === "CQS" ? { cqsMapping } : {}), siteId: siteId || null, type, programName, ...(instrumentKind ? { instrumentKind } : {}), instrumentName: target.title, activityName, activityType, description, ...(setup.draft.timeZone ? { timeZone: setup.draft.timeZone } : {}), ...(setup.draft.categoryWeights !== undefined ? { categoryWeights: setup.draft.categoryWeights } : {}), ...(setup.draft.subcategoryWeights !== undefined ? { subcategoryWeights: setup.draft.subcategoryWeights } : {}), questions: (instrumentKind === "LEARNING" && weightsReady ? applyWeightedScoring(configuredQuestions, analysisWeights) : configuredQuestions).map(edit => SurveySetupQuestionSchema.parse({ ...edit, classification: questionClassification(edit), text: preview?.scoredQuestions.find(question => question.externalId === edit.externalId)?.text ?? edit.text })) },
    });
    savedDraft.current = editableDraft(saved.draft);
    hasStoredDraft.current = true;
    setSetup({ ...setup, ...saved });
    setDescription(saved.draft.description ?? "");
    setProgramName(saved.draft.programName ?? (saved.draft.type === "LOCAL" ? "Local" : saved.draft.type === "VISITING" ? "Visiting" : "Otro"));
    setInstrumentKind(saved.draft.instrumentKind ?? "");
    setInstrumentName(saved.draft.instrumentName); setActivityName(saved.draft.activityName); setActivityType(saved.draft.activityType ?? "");
    setQuestionEdits(saved.draft.questions ?? []);
    setAnalysisWeights(saved.draft.analysisWeights ?? []);
    setMatrixDefaults(saved.draft.matrixDefaults ?? []);
    setCqsMapping(saved.draft.cqsMapping ?? emptyCqsMapping());
    return saved;
  }

  async function saveDraft() {
    if (!dirty || !preview || submitting.current) return;
    setSaving(true); setError(null); setSavedMessage(false);
    try { await persistDraft(); setSavedMessage(true); setPage(1); setRevision(value => value + 1); }
    catch (err) { setError(err instanceof Error ? err.message : t("unregistered.error")); }
    finally { setSaving(false); }
  }

  async function saveAndContinue() {
    if (submitting.current || !setup || !preview || step >= 5) return;
    if (!canContinue) { setShowStepErrors(true); return; }
    submitting.current = true;
    setSaving(true); setError(null); setSavedMessage(false);
    try {
      if (shouldSaveSetupDraft(dirty, hasStoredDraft.current, configuredQuestions, setup.draft.questions ?? []) || step === 3 && instrumentKind === "LEARNING" && JSON.stringify(applyWeightedScoring(configuredQuestions, analysisWeights)) !== JSON.stringify(configuredQuestions)) {
        await persistDraft();
        setPage(1); setRevision(value => value + 1); setSavedMessage(true);
      }
      setShowStepErrors(false); setStep((instrumentKind === "CQS" ? step === 1 ? 3 : 5 : step + 1) as SetupStep);
    } catch (err) { setError(err instanceof Error ? err.message : t("unregistered.error")); }
    finally { setSaving(false); submitting.current = false; }
  }

  function loadCsvDraft(draft: import("@epi/shared").SurveySetupDraft) {
    setSiteId(draft.siteId ?? ""); setType(draft.type); setProgramName(draft.programName ?? ""); setInstrumentKind(draft.instrumentKind ?? ""); setActivityName(draft.activityName); setActivityType(draft.activityType ?? ""); setDescription(draft.description ?? ""); setQuestionEdits(draft.questions ?? []); setAnalysisWeights(draft.analysisWeights ?? []); setCqsMapping(draft.cqsMapping ?? emptyCqsMapping()); setMatrixDefaults([]); setSavedMessage(false); setShowStepErrors(false); setStep(1);
  }

  async function handleSync() {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const data = await surveyApi.syncJotformForms(accountId);
      setSyncMessage(`${t("jotformCatalog.syncResultPrefix")} ${data.added.length}`);
      setRevision((value) => value + 1);
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : t("jotformCatalog.syncError"));
    } finally { setSyncing(false); }
  }

  function openModal(form: JotformFormDto) {
    savedDraft.current = null; hasStoredDraft.current = form.hasDraft ?? false; resumePending.current = !!form.hasDraft; setConfirmExit(false);
    setShowStepErrors(false);
    setTarget(form);
    setPreview(null);
    setPreviewError(null);
    setSiteId("");
    setType("LOCAL");
    setStep(1);
    setSetup(null); setSetupError(null); setSavedMessage(false);
    setDescription(""); setProgramName(""); setInstrumentKind(""); setInstrumentName(form.title); setActivityName(""); setActivityType(""); setQuestionEdits([]); setAnalysisWeights([]); setCqsMapping(emptyCqsMapping());
    setError(null);
  }

  function closeModal() { if (!saving) { if (dirty) setConfirmExit(true); else setTarget(null); } }

  async function showMigration(formId: string) {
    setMigrationFormId(formId);
    try {
      const progress = await surveyApi.migrationStatus(formId);
      setMigration(migrationProgress(progress, t));
      setMigrationAutoSync(progress.autoSync ?? false);
    } catch (error) { setLoadError(error instanceof Error ? error.message : "No se pudo consultar la migración"); }
  }

  useEffect(() => {
    if (!migration?.running || !migrationFormId) return;
    let active = true;
    const timer = setInterval(() => {
      void surveyApi.migrationStatus(migrationFormId).then(progress => {
        if (!active || progress.status === "IDLE") return;
        setMigration(migrationProgress(progress, t));
      }).catch(() => {
        if (active) setMigration(current => current && { ...current, running: false, retry: true, message: "No se pudo consultar el avance. El proceso puede seguir en curso; puedes volver a consultar o reintentar sin duplicar respuestas." });
      });
    }, 2000);
    return () => { active = false; clearInterval(timer); };
  }, [migration?.running, migrationFormId]);

  async function runMigration(definitionId: string) {
    setMigration({ definitionId, running: true, message: t("migration.running"), retry: false });
    try {
      const result = await surveyApi.migrateResponses(definitionId);
      setMigration({ definitionId, running: false, ...migrationResult(result, t) });
    } catch {
      setMigration({ definitionId, running: false, message: "No se pudieron migrar las encuestas. Si se perdió la conexión, el proceso puede seguir en curso. El instrumento quedó asociado; puedes reintentar sin duplicar respuestas.", retry: true });
    }
  }

  function versionResult(result: { updated: number; inCourse: number; published: number; pending: number; errors: number }) {
    return `Respuestas actualizadas: ${result.updated}. En cursos sin actualizar (mantienen su versión anterior): ${result.inCourse}. Protegidas por publicación o completadas: ${result.published}. Pendientes de revisión: ${result.pending}. Errores: ${result.errors}.`;
  }
  useEffect(() => {
    if (!progressForm) return;
    let active = true;
    const load = () => void surveyApi.reprocessVersionsProgress(progressForm).then(value => { if (active) { setVersionProgress(value); setProgressError(null); } }).catch(() => { if (active) setProgressError("No se pudo consultar el avance."); });
    load();
    const timer = setInterval(load, 3000);
    return () => { active = false; clearInterval(timer); };
  }, [progressForm]);

  async function reprocessVersions(formId: string) {
    setReprocessingForm(formId); setProgressForm(formId); setVersionProgress(null); setProgressError(null); setSyncMessage(null); setLoadError(null);
    try { setSyncMessage(versionResult(await surveyApi.reprocessVersions(formId))); }
    catch (error) { setLoadError(error instanceof Error ? error.message : "No se pudieron actualizar las respuestas históricas."); }
    finally { setReprocessingForm(null); }
  }

  async function associate() {
    if (submitting.current || !target || !siteId || !preview || !setup || step !== 5) return;
    submitting.current = true;
    setSaving(true);
    setError(null);
    try {
      const currentQuestions = configuredQuestions.map(edit => SurveySetupQuestionSchema.parse({ ...edit, classification: questionClassification(edit), text: preview.scoredQuestions.find(question => question.externalId === edit.externalId)?.text ?? edit.text }));
      const weightedChanged = instrumentKind === "LEARNING" && weightsReady && JSON.stringify(applyWeightedScoring(configuredQuestions, analysisWeights)) !== JSON.stringify(configuredQuestions);
      const revision = weightedChanged || shouldSaveSetupDraft(dirty, hasStoredDraft.current, currentQuestions, setup.draft.questions ?? []) ? (await persistDraft()).revision : setup.revision;
      await surveyApi.registerDefinition({ jotformFormId: target.id, siteId, type, setupRevision: revision, ...(setup.draft.baseDefinitionId ? { baseDefinitionId: setup.draft.baseDefinitionId } : {}) });
      if (setup.activeVersion) setSyncMessage(`Se activó la versión ${setup.activeVersion.version + 1}. Las respuestas históricas y cursos existentes conservan su versión hasta que decidas actualizarlos.`);
      setTarget(null);
      setRevision((value) => value + 1);
      onRegistered();
      if (!setup.activeVersion) { setMigrationAutoSync(true); setMigrationFormId(target.id); setMigration({ definitionId: "", running: false, message: "La migración de respuestas quedó programada automáticamente. Puedes consultar su avance desde el menú del instrumento.", retry: false }); }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("unregistered.error"));
    } finally { setSaving(false); submitting.current = false; }
  }

  const staleEdits = preview ? questionEdits.filter((edit) => !preview.scoredQuestions.some((question) => question.externalId === edit.externalId)) : [];
  const configuredQuestions = individualMatrixQuestions(preview?.scoredQuestions.map(question => {
    const configured = { ...question, ...questionEdits.find(edit => edit.externalId === question.externalId), text: question.text };
    const current = question.type === "OPEN_TEXT" ? preserveOpenQuestion(configured) : configured;
    return instrumentQuestion({ ...current, classification: questionClassification(current) });
  }) ?? [], matrixDefaults).map(question => inheritActiveQuestionReview(instrumentQuestion(question), setup?.activeVersion?.draft.questions?.find(active => active.externalId === question.externalId), categoryCatalog.organizationId === organizationId ? categoryCatalog.items : [], organizationId));
  const questionSections = [...new Map(configuredQuestions.filter(question => !question.sourceContext?.matrixParent).map(question => { const section = questionSection(question); return [section.key, { ...section, heading: question.sourceContext?.section?.text }]; })).values()];
  const sectionQuestions = configuredQuestions.filter(question => !question.sourceContext?.matrixParent && jotformDisplayText(question.text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().includes(questionSearch.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase()) && (!sectionFilter || questionSection(question).key === sectionFilter) && (!categoryFilter || question.classification?.category === categoryFilter) && (!subcategoryFilter || question.classification?.subcategory === subcategoryFilter));
  const currentCatalog = categoryCatalog.organizationId === organizationId ? categoryCatalog.items : [];
  const issueForQuestion = (question: (typeof configuredQuestions)[number]) => questionSetupIssue(question, configuredQuestions, currentCatalog, organizationId, categoriesLoading || !!categoryError, preview?.scoredQuestions.find(source => source.externalId === question.externalId));
  const questionIssues = new Map(sectionQuestions.map(question => [question.externalId, issueForQuestion(question)]));
  const questionStatuses = new Map(sectionQuestions.map(question => [question.externalId, questionSetupStatus(question, questionIssues.get(question.externalId) ?? null)]));
  const reviewedIds = new Set(sectionQuestions.filter(question => questionStatuses.get(question.externalId) === "ready").map(question => question.externalId));
  const pendingQuestions = sectionQuestions.filter(question => questionStatuses.get(question.externalId) === "pending").length;
  const incompleteQuestions = sectionQuestions.filter(question => questionStatuses.get(question.externalId) === "incomplete").length;
  const visibleQuestions = sectionQuestions.filter(question => statusFilter === "all" || questionStatuses.get(question.externalId) === statusFilter);
  const visibleQuestionIds = visibleQuestions.map(question => question.externalId);
  const allVisibleSelected = visibleQuestionIds.length > 0 && visibleQuestionIds.every(id => selectedQuestions.includes(id));
  const multipleActivities = questionEdits.filter((question) => question.role === "ACTIVITY").length > 1;
  const multipleSchools = questionEdits.filter((question) => question.role === "SCHOOL_GROUP").length > 1;
  const multipleIdentifiers = questionEdits.filter((question) => question.role === "IDENTIFIER").length > 1;
  const multipleMoments = questionEdits.filter((question) => question.role === "MOMENT").length > 1;
  const incompleteMoment = configuredQuestions.some(incompleteQuestionMoment);
  const contextIssues = instrumentKind === "LEARNING" ? learningContextIssues(configuredQuestions.filter(question => !question.sourceContext?.matrixParent), true) : [];
  const includeIaa = instrumentKind !== "CQS" && instrumentKind !== "FOLLOW_UP";
  const participationReady = instrumentKind === "CQS" || configuredQuestions.every(question => !canConfigureAnalysis(question) || question.analysisParticipation != null);
  const weightsReady = instrumentKind === "CQS" || (participationReady && analysisWeightsReady(configuredQuestions, analysisWeights, includeIaa));
  const scoringReady = instrumentKind === "CQS" || assistantScoringReady(configuredQuestions);
  const analysisRulesReady = weightsReady && scoringReady;
  const invalidFilter = configuredQuestions.some(invalidQuestionFilter);
  const catalogQuestionsReady = !categoriesLoading && !categoryError && configuredQuestions.every(question => !questionCatalogIssue(question, categoryCatalog.organizationId === organizationId ? categoryCatalog.items : [], organizationId, true));
  const invalidQuestions = multipleActivities || multipleSchools || multipleMoments || multipleIdentifiers || staleEdits.length > 0 || questionEdits.some((edit) => !edit.text.trim());

  const mappingErrors = [...cqsMappingIssues(cqsMapping, configuredQuestions.map(question => question.externalId)), ...cqsReportRuleIssues(cqsMapping, configuredQuestions)];
  const stepState = {
    generalReady: !!setup && !!siteId && !!instrumentName.trim() && !!instrumentKind && !!programName && !!activityType && !!selectedSite?.programs?.includes(programName) && !!selectedSite?.activityTypes?.includes(activityType) && !optionsError,
    questionsReady: (instrumentKind === "CQS" || catalogQuestionsReady) && !!preview && !preview.skipped.some(question => question.type === "control_matrix") && !previewError && !invalidQuestions && !incompleteMoment && !invalidFilter && !contextIssues.length,
    weightsReady: weightsReady && (instrumentKind !== "CQS" || mappingErrors.length === 0),
    scoringReady,
  };
  const canContinue = canContinueSetup(step, stepState);
  const completedSteps = ([1, 2, 3, 4] as const).filter(item => canContinueSetup(item, stepState));
  useEffect(() => {
    if (!resumePending.current || !setup || !preview || categoriesLoading || !!categoryError) return;
    resumePending.current = false;
    const next = instrumentKind === "CQS" ? !stepState.generalReady ? 1 : mappingErrors.length ? 3 : 5 : ([1, 2, 3, 4] as const).find(item => !canContinueSetup(item, stepState));
    setStep(next ?? 5);
  }, [setup, preview, categoriesLoading, categoryError, siteId, programName, activityType]);

  const generalErrors = [
    !siteId && "Selecciona un sitio.", !instrumentKind && "Selecciona el tipo de instrumento.",
    !programName && "Selecciona un programa.", !activityType && "Selecciona el tipo de actividad.",
    !!programName && !!selectedSite && !selectedSite.programs?.includes(programName) && "El programa no pertenece al sitio seleccionado.",
    !!activityType && !!selectedSite && !selectedSite.activityTypes?.includes(activityType) && "El tipo de actividad no pertenece al sitio seleccionado.",
  ].filter((value): value is string => Boolean(value));
  const reviewErrors = (instrumentKind === "CQS" ? [] : configuredQuestions.filter(question => !question.sourceContext?.matrixParent)).flatMap(question => {
    const issue = issueForQuestion(question);
    return issue ? [{ question, issue }] : [];
  });
  const scoringErrors = configuredQuestions.filter(question => instrumentKind !== "CQS" && canConfigureAnalysis(question) && !assistantScoringReady([question], "pre_post")).map(question => {
    const rule = question.analysisScoring?.find(item => item.analysisType === "pre_post");
    const reason = !rule ? "falta la regla de puntuación" : rule.maxScore === null || rule.maxScore === undefined ? "falta el puntaje máximo" : question.type === "ONE_ANSWER" && rule.scoringMode !== "ordered_scale" && !rule.correctAnswer ? "falta la respuesta correcta" : "revisa la escala, las opciones y las respuestas no puntuables";
    return { question, reason };
  });
  function showQuestionError(externalId: string) {
    setStep(2); setSectionFilter(""); setStatusFilter("all"); setCategoryFilter(""); setSubcategoryFilter(""); setQuestionSearch("");
    setOpenQuestionIds([externalId]);
    requestAnimationFrame(() => document.getElementById(`${target?.id}-question-${externalId}`)?.focus());
  }

  function editQuestions(questions: SurveySetupQuestion[]) {
    questions = individualMatrixQuestions(questions);
    if (instrumentKind === "LEARNING" && weightsReady) questions = applyWeightedScoring(questions as (SurveySetupQuestion & { options: string[] })[], analysisWeights);
    const ids = new Set(questions.map(question => question.externalId));
    setQuestionEdits(previous => [...previous.filter(question => !ids.has(question.externalId)), ...questions]);
    setSavedMessage(false);
  }
  function editQuestion(question: (typeof configuredQuestions)[number], reviewed?: boolean) {
    const all = configuredQuestions.map(item => item.externalId === question.externalId ? question : item);
    const issue = questionSetupIssue(question, all, currentCatalog, organizationId, categoriesLoading || !!categoryError, preview?.scoredQuestions.find(source => source.externalId === question.externalId));
    const next = setQuestionSetupReview(question, reviewed ?? !!question.setupReviewed, issue);
    editQuestions([next]);
  }

  const bulkSelection = subcategories.find(item => item.value === bulkCategory);
  const bulkResult = applyBulkEdits(configuredQuestions, selectedQuestions, {
    ...(bulkType ? { type: bulkType as SurveySetupQuestion["type"] } : {}),
    ...(bulkRole ? { role: bulkRole as NonNullable<SurveySetupQuestion["role"]> } : {}),
    ...(bulkSelection ? { classification: { category: bulkSelection.category, subcategory: bulkSelection.subcategory } } : {}),
    ...(bulkReview === "pending" || bulkReview === "reviewed" ? { review: bulkReview } : {}),
  }, (question, all) => questionSetupIssue(question, all, currentCatalog, organizationId, categoriesLoading || !!categoryError, preview?.scoredQuestions.find(source => source.externalId === question.externalId)), question => preview?.scoredQuestions.find(source => source.externalId === question.externalId)?.type === "OPEN_TEXT");
  function applySelectedChanges() {
    if (bulkResult.error) { setBulkMessage(bulkResult.error); return; }
    setBulkOutcome(configuredQuestions.filter(question => selectedQuestions.includes(question.externalId)).map(question => {
      const updated = bulkResult.changed.find(item => item.externalId === question.externalId);
      return { id: question.externalId, text: jotformDisplayText(question.text), status: !updated ? "Sin cambios: incompatible" : updated.setupReviewed ? "Actualizada · revisada" : "Actualizada · pendiente" };
    }));
    editQuestions(bulkResult.changed);
    setBulkMessage(`${bulkResult.changed.length} preguntas actualizadas · ${bulkResult.pending} pendientes de revisión · ${bulkResult.skipped} incompatibles sin cambios.`);
    setSelectedQuestions([]); setBulkConfirm(false); setBulkEditor(false);
  }

  const columns: Column<JotformFormDto>[] = [
    { key: "title", header: t("jotformCatalog.table.title") },
    { key: "accountName", header: t("jotformCatalog.table.account"), render: (form) => form.accountName ?? "—" },
    { key: "id", header: t("jotformCatalog.table.id") },
    { key: "registered", header: t("jotformCatalog.table.status"), render: (form) => <div className="flex flex-wrap gap-1"><Badge color={form.registered ? "green" : form.hasDraft ? "yellow" : "blue"}>{form.registered ? `Vinculada · v${form.activeVersion ?? "?"}` : form.hasDraft ? "Borrador" : t("jotformCatalog.new")}</Badge>{form.registered && form.hasDraft && <Badge color="yellow">{translateScreen("interface.long27")}</Badge>}</div> },
    { key: "syncedAt", header: t("jotformCatalog.table.syncedAt"), render: (form) => new Date(form.syncedAt).toLocaleString() },
    { key: "actions", header: "", align: "right", render: (form) => form.registered ? <button type="button" aria-label={`Acciones para ${form.title}`} title={t("i18nPass.acciones_83")} aria-haspopup="menu" aria-expanded={formMenu?.form.id === form.id} onClick={event => setFormMenu({ anchor: event.currentTarget, form })} className="inline-flex h-9 w-9 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-primary"><MoreVertIcon fontSize="small" /></button> : <Button size="sm" onClick={() => openModal(form)}>{form.hasDraft ? "Continuar borrador" : t("unregistered.associate")}</Button> },
  ];

  return (
    <>
    {dataRouter && <UnsavedNavigationGuard enabled={!!target && dirty} />}
    {!target && <Card className="sge-filter-panel">
      <Label variant="subtitle">{t("jotformCatalog.title")}</Label>
      <p className="mb-4 text-sm text-gray-500">{t("jotformCatalog.body")}</p>
      <div className="sge-catalog-filters mb-3 flex flex-wrap items-end gap-3">
        <Dropdown label={t("jotformCatalog.account")} options={[
          { label: t("jotformCatalog.allAccounts"), value: "" },
          ...accounts.map((account) => ({ label: account.name, value: account.id })),
        ]} value={accountId} onChange={(value) => { setAccountId(value); setLabelFilter(""); setPage(1); }} />
        <Dropdown label={t("jotformCatalog.labels")} value={labelFilter} options={[{ value: "", label: t("jotformCatalog.allLabels") }, { value: "none", label: t("jotformCatalog.noLabels") }, ...labels.map(label => ({ value: `label:${label.id}`, label: label.name }))]} onChange={(value) => { setLabelFilter(value); setPage(1); }} />
        <TextField label={t("i18nPass.buscar_instrumento_84")} value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
        <Dropdown label={t("i18nPass.estado_de_configuracion_85")} value={registrationFilter} options={[{ value: "true", label: t("i18nPass.configurados_86") }, { value: "draft", label: t("i18nPass.borrador_87") }, { value: "false", label: translateScreen("screens.26") }, { value: "", label: translateScreen("reports.all") }]} onChange={value => { setRegistrationFilter(value); setPage(1); }} />
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {!accountId && <p className="text-sm text-gray-500">{t("jotformCatalog.selectLabelAccount")}</p>}
          {labelsError && <p role="alert" className="text-danger">{labelsError}</p>}
        </div>
        <Button size="sm" variant="secondary" loading={syncing} onClick={() => void handleSync()}>{t("jotformCatalog.sync")}</Button>
      </div>
      {syncMessage && <p role="status" className="mb-3 text-sm text-primary">{syncMessage}</p>}
      {(loadError || optionsError) && <div role="alert" className="mb-3 text-sm text-danger">
        <p>{loadError ?? optionsError}</p>
        <Button variant="secondary" size="sm" onClick={() => setRevision((value) => value + 1)}>{t("jotformCatalog.retry")}</Button>
      </div>}
      <Table columns={columns} rows={loadError ? [] : result.forms} keyExtractor={(form) => form.id} loading={loading} emptyText={t(accountId ? "jotformCatalog.noMatches" : "jotformCatalog.empty")} />
      <Menu anchorEl={formMenu?.anchor ?? null} open={!!formMenu} onClose={() => setFormMenu(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        <MenuItem onClick={() => { if (formMenu) openModal(formMenu.form); setFormMenu(null); }}>{translateScreen("common.edit")}</MenuItem>
        <MenuItem onClick={() => { if (formMenu) void showMigration(formMenu.form.id); setFormMenu(null); }}>{t("jotformCatalog.refreshResponses")}</MenuItem>
        <MenuItem disabled={!!reprocessingForm} onClick={() => { if (formMenu) void reprocessVersions(formMenu.form.id); setFormMenu(null); }}>{translateScreen("interface.long28")}</MenuItem>
        <MenuItem onClick={() => { if (formMenu) setCourseVersionForm(formMenu.form.id); setFormMenu(null); }}>{translateScreen("interface.long29")}</MenuItem>
        <MenuItem onClick={() => { if (formMenu) { setProgressForm(formMenu.form.id); setVersionProgress(null); setProgressError(null); } setFormMenu(null); }}>{t("i18nPass.ver_avance_88")}</MenuItem>
      </Menu>
      {!loadError && <Pagination meta={result.meta} onPageChange={setPage} disabled={loading} />}
    </Card>}

    {courseVersionForm && <CourseVersionPreview formId={courseVersionForm} onClose={() => setCourseVersionForm(null)} />}

    {target && <section className="sge-instrument-wizard min-w-0 space-y-5" aria-label={t("i18nPass.configuracion_del_instrumento_89")}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="w-full min-w-0 space-y-3"><h1 className="text-xl font-semibold">{setup?.activeVersion ? "Nueva versión de" : t("unregistered.associateTitlePrefix")} {target.title}</h1><Button variant="ghost" disabled={saving} onClick={closeModal}>{t("i18nPass.volver_a_instrumentos_90")}</Button><nav aria-label={t("i18nPass.progreso_de_configuracion_91")} className="sge-wizard-steps">
          {(instrumentKind === "CQS" ? ([1, 3, 5] as const) : ([1, 2, 3, 4, 5] as const)).map(item => {
            const active = step === item;
            const completed = item < step && completedSteps.includes(item as 1 | 2 | 3 | 4);
            const label = instrumentKind === "CQS" ? item === 1 ? t("wizard.general") : item === 3 ? t("wizard.cqsQuestions") : t("wizard.activate") : t(`surveySetup.step${item}`);
            const number = setupStepNumber(item, instrumentKind);
            return <button key={item} type="button" aria-current={active ? "step" : undefined}
              disabled={saving || (item > step && !canContinueSetup((item - 1) as SetupStep, stepState))}
              onClick={() => { setShowStepErrors(false); setStep(item); }}
              className={`sge-wizard-step${active ? " is-active" : completed ? " is-complete" : ""}`}>
              <span className="sge-wizard-step__number" aria-hidden="true">{completed ? "✓" : number}</span>
              <span className="sge-wizard-step__text"><span className="sge-wizard-step__caption">{lang === "en" ? "Step" : "Paso"} {number}</span><span className="sge-wizard-step__label">{label}</span></span>
            </button>;
          })}
        </nav></div>
      </div>
      <Card className="min-w-0 max-w-full"><div className="min-w-0 space-y-4">

          <div ref={stepHeading} tabIndex={-1}><Label variant="subtitle">{instrumentKind === "CQS" ? step === 1 ? t("wizard.general") : step === 3 ? t("wizard.cqsQuestions") : t("wizard.activate") : t(`surveySetup.step${step}`)}</Label></div>
          {error && <p role="alert" className="rounded border border-red-300 p-3 text-sm text-danger">{error}</p>}
          {showStepErrors && setup && (generalErrors.length > 0 || step > 1 && (contextIssues.length > 0 || reviewErrors.length > 0 || step > 2 && !analysisRulesReady)) && <div className="space-y-1 rounded border border-amber-300 bg-amber-50 p-3 text-sm" role="status">
            <p className="font-semibold">{translateScreen("interface.long30")}</p>
            {generalErrors.map(message => <p key={message}><button type="button" className="sge-action-link" onClick={() => { setStep(1); requestAnimationFrame(() => stepHeading.current?.focus()); }}>{message}</button></p>)}
            {step > 1 && contextIssues.map(message => <p key={message}>{message}</p>)}
            {step > 1 && reviewErrors.map(({ question, issue }) => <p key={question.externalId}><button type="button" className="sge-action-link" onClick={() => showQuestionError(question.externalId)}>{jotformDisplayText(question.text)}</button>: {issue}</p>)}
            {step > 3 && scoringErrors.map(({ question, reason }) => <p key={`score:${question.externalId}`}><button type="button" className="sge-action-link" onClick={() => { if (!configuredForAnalysis(question, "pre_post")) { showQuestionError(question.externalId); return; } setStep(4); setScoringTarget(current => ({ id: question.externalId, request: (current?.request ?? 0) + 1 })); }}>{jotformDisplayText(question.text)}</button>: {reason}.</p>)}
            {step > 2 && !weightsReady && <p>{translateScreen("interface.long31")}</p>}
          </div>}
          {setupError && <div role="alert"><p className="text-sm text-danger">{setupError}</p><Button variant="secondary" onClick={() => setSetupReload((value) => value + 1)}>{t("jotformCatalog.retry")}</Button></div>}
          {!setup && !setupError && <Skeleton />}
          {setup?.activeVersion && <p className="rounded border p-2 text-sm">{t("translationFragments.editDraft")}{" "}{setup.activeVersion.version + 1}{t("translationFragments.versionActive")}{" "}{setup.activeVersion.version}{" "}{t("translationFragments.remainsActive")}</p>}
          {savedMessage && <p role="status" className="text-sm text-primary">{t("surveySetup.saved")}</p>}
          {step < 5 ? <fieldset disabled={saving || !setup} className="min-w-0 space-y-4" onChange={() => setSavedMessage(false)}>
            {step === 1 && <>
            {setup && preview && target && <InstrumentConfigCsv key={target.id} formId={target.id} draft={{ ...setup.draft, configurationMode: "instrument", siteId: siteId || null, type, programName, ...(instrumentKind ? { instrumentKind } : {}), ...(instrumentKind === "CQS" ? { cqsMapping } : {}), instrumentName, activityName, activityType, description, questions: configuredQuestions, analysisWeights, matrixDefaults: [] }} questions={configuredQuestions} sourceQuestions={individualMatrixQuestions(preview.scoredQuestions, []).map(question => instrumentQuestion(question))} protectedIds={questionEdits.filter(item => item.setupReviewed || item.classification?.category || item.analysisScoring?.length || item.isFilter || item.momentMappings?.length || (item.role && !["SCORED", "INFORMATIONAL"].includes(item.role))).map(item => item.externalId)} categories={categoryCatalog.organizationId === organizationId ? categoryCatalog.items : []} catalogReady={!categoriesLoading && !categoryError} sites={sites} onApply={loadCsvDraft} importedFileName={importedFileName} onFileLoaded={setImportedFileName} />}
            <div className="grid min-w-0 grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <TextField label={t("surveySetup.instrument")} value={instrumentName} readOnly />
            <TextField label={t("surveySetup.description")} value={description} maxLength={2000} onChange={(event) => setDescription(event.target.value)} />
            <Dropdown label={t("i18nPass.tipo_de_instrumento_92")} error={showStepErrors && !instrumentKind ? "Selecciona el tipo de instrumento." : undefined} value={instrumentKind} options={kindOptions} onChange={value => setInstrumentKind(value as typeof instrumentKind)} />
            <Dropdown label={"* " + t("unregistered.site")} error={showStepErrors && !siteId ? "Selecciona un sitio." : undefined} options={[{ label: t("unregistered.selectSitePlaceholder"), value: "" }, ...sites.filter(site => site.isActive).map((site) => ({ label: site.name, value: site.id }))]} value={siteId} disabled={!!setup?.activeVersion} onChange={value => { setSiteId(value); setProgramName(""); setActivityType(""); }} />
            <Dropdown label={"* " + t("surveySetup.program")} error={showStepErrors ? (!programName ? "Selecciona un programa." : selectedSite && !selectedSite.programs?.includes(programName) ? "El programa no pertenece al sitio." : undefined) : undefined} value={programName} options={[{ value: "", label: t("i18nPass.selecciona_el_programa_93") }, ...(selectedSite?.programs ?? []).map(name => ({ value: name, label: name }))]} onChange={value => { setProgramName(value); setType(value === "Local" ? "LOCAL" : value === "Visiting" ? "VISITING" : "OTHER"); }} />
            <Dropdown label={"* " + t("surveySetup.activityType")} error={showStepErrors ? (!activityType ? "Selecciona el tipo de actividad." : selectedSite && !selectedSite.activityTypes?.includes(activityType) ? "El tipo de actividad no pertenece al sitio." : undefined) : undefined} value={activityType} options={[{ value: "", label: t("i18nPass.selecciona_el_tipo_de_actividad_94") }, ...(selectedSite?.activityTypes ?? []).map(name => ({ value: name, label: name }))]} onChange={setActivityType} />
            </div>
            {siteId && !selectedSite?.activityTypes?.length && <p role="status" className="text-sm">{translateScreen("interface.long32")}</p>}
            </>}
            {(step === 2 || step === 3 || step === 4) && instrumentKind !== "CQS" && <>
            {categoriesLoading && <Skeleton />}
            {categoryError && <div role="alert" className="text-sm text-danger"><p>{categoryError}</p><Button variant="secondary" onClick={() => setCategoryReload((value) => value + 1)}>{t("jotformCatalog.retry")}</Button></div>}
            <p className="text-sm text-gray-500">{t("surveySetup.categoriesHint")}</p>
            {preview?.skipped.some(question => question.type === "control_matrix") && <p role="alert" className="text-sm text-danger">{translateScreen("interface.long33")}</p>}
            </>}
            {preview && step > 1 && <div className="space-y-3">
              {step === 2 && <><Label>{t("surveySetup.editQuestions")}</Label><p className="text-sm text-gray-500">{t("surveySetup.editQuestionsHint")}</p></>}
              {(step === 3 || step === 4) && instrumentKind !== "CQS" && <SetupAnalysisScoring showErrors={showStepErrors} key={`${target?.id}-${step}`} view={step === 3 ? "groups" : "questions"} focusRequest={scoringTarget} onFocusHandled={() => setScoringTarget(null)} reuseScope={organizationId && target ? { organizationId, surveyType: type, formId: target.id } : undefined} instrumentMode questions={configuredQuestions} onChange={editQuestions} weights={analysisWeights} includeIaa={includeIaa} onWeightsChange={weights => { setAnalysisWeights(weights); setSavedMessage(false); }} />}
              {step === 3 && instrumentKind === "CQS" && <>{preview.skipped.filter(question => question.type === "control_matrix").map(question => <p role="alert" key={question.externalId} className="text-sm text-danger">{jotformDisplayText(question.text ?? "")}: {question.reason}</p>)}<CqsMappingEditor value={cqsMapping} questions={configuredQuestions} onChange={value => { setCqsMapping(value); setSavedMessage(false); }} />{showStepErrors && mappingErrors.map(issue => <p role="alert" className="text-danger" key={issue}>{issue}</p>)}<p className="text-sm">{translateScreen("interface.long34")}</p></>}

              {step === 2 && instrumentKind !== "CQS" && <div className="rounded border p-3"><Dropdown label={`${instrumentKind === "LEARNING" ? "* " : ""}${t("wizard.activityQuestion")}`} value={configuredQuestions.find(question => question.role === "ACTIVITY")?.externalId ?? ""} options={[{ value: "", label: t("i18nPass.selecciona_una_pregunta_24") }, ...configuredQuestions.filter(question => !question.sourceContext?.matrixParent && !question.sourceContext?.matrix && (!question.role || ["ACTIVITY", "SCORED", "INFORMATIONAL", "EXCLUDED"].includes(question.role))).map(question => ({ value: question.externalId, label: jotformDisplayText(question.text) }))]} onChange={id => { const changed = configuredQuestions.filter(question => question.role === "ACTIVITY" || question.externalId === id).map(question => ({ ...question, role: question.externalId === id ? "ACTIVITY" as const : "INFORMATIONAL" as const, weight: null, setupReviewed: false })); editQuestions(changed); }} /><p className="mt-2 text-sm text-gray-600">{t("wizard.activityQuestionHelp")}</p></div>}
              {step === 2 && <><div className="grid min-w-0 grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-3"><Dropdown label={t("i18nPass.filtrar_preguntas_por_seccion_95")} value={sectionFilter} options={[{ value: "", label: t("i18nPass.todas_las_secciones_96") }, ...questionSections.map(section => ({ value: section.key, label: questionSections.filter(item => item.label === section.label).length > 1 && section.heading ? `${jotformDisplayText(section.label)} (${jotformDisplayText(section.heading)})` : jotformDisplayText(section.label) }))]} onChange={value => { setSectionFilter(value); }} /><Dropdown label={t("i18nPass.estado_en_el_paso_2_97")} value={statusFilter} options={[{ value: "all", label: translateScreen("interface.extra5") }, { value: "pending", label: translateScreen("interface.extra39") }, { value: "incomplete", label: t("i18nPass.solo_incompletas_98") }, { value: "ready", label: t("i18nPass.solo_revisadas_99") }]} onChange={value => { setStatusFilter(value); }} />
              <TextField label={t("i18nPass.buscar_pregunta_100")} value={questionSearch} onChange={event => setQuestionSearch(event.target.value)} />
              <Dropdown label={translateScreen("interface.extra22")} value={categoryFilter} options={[{ value: "", label: translateScreen("reports.allCategories") }, ...[...new Set(categoryCatalog.items.filter(item => item.isActive).map(item => item.name))].sort().map(name => ({ value: name, label: name }))]} onChange={value => { setCategoryFilter(value); setSubcategoryFilter(""); }} />
              <Dropdown label={t("i18nPass.filtrar_preguntas_por_subcategoria_101")} value={subcategoryFilter} options={[{ value: "", label: t("i18nPass.todas_las_subcategorias_102") }, ...[...new Set(categoryCatalog.items.filter(item => item.isActive && (!categoryFilter || item.name === categoryFilter) && item.subcategory).map(item => item.subcategory!))].sort().map(name => ({ value: name, label: name }))]} onChange={setSubcategoryFilter} />
              </div>
              <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded border bg-white p-3 shadow-sm"><span>{selectedQuestions.length} {t("wizard.selectedQuestions")}</span><Button size="sm" variant="secondary" disabled={!visibleQuestionIds.length} onClick={() => setSelectedQuestions(current => toggleVisibleQuestions(current, visibleQuestionIds))}>{allVisibleSelected ? t("i18nPass.deseleccionar_visibles_34") : t("i18nPass.seleccionar_todas_las_visibles_35")}</Button><Button size="sm" variant="secondary" disabled={!selectedQuestions.length} onClick={() => { setBulkRole(""); setBulkType(""); setBulkCategory(""); setBulkReview(""); setBulkEditor(true); }}>{t("i18nPass.editar_seleccionadas_36")}</Button><Button size="sm" variant="ghost" disabled={!selectedQuestions.length} onClick={() => setSelectedQuestions([])}>{translateScreen("interface.extra40")}</Button></div>
              {bulkMessage && <div role="status" className="text-sm"><p>{bulkMessage}</p>{!!bulkOutcome.length && <details><summary className="cursor-pointer">{t("i18nPass.ver_resultado_por_pregunta_103")}</summary><ul className="list-disc pl-5">{bulkOutcome.map(item => <li key={item.id}>{item.text}: {item.status}</li>)}</ul></details>}</div>}
              <p className="text-sm" role="status">{reviewedIds.size}{" "}{t("translationFragments.reviewed")}{" "}{pendingQuestions}{" "}{t("translationFragments.pending")}{" "}{incompleteQuestions}{" "}{t("translationFragments.incomplete")}{" "}{visibleQuestions.length}{" "}{t("translationFragments.visible")}</p>
              {!visibleQuestions.length && <p className="text-sm text-gray-500">{translateScreen("interface.long35")}</p>}</>}
              {step === 2 && [false, true].map(conditional => <section key={String(conditional)} className="space-y-3">
                {conditional && <h3 className="border-t pt-4 font-semibold">{t("i18nPass.preguntas_ocultas_o_condicionales_104")}</h3>}
                {conditional && !visibleQuestions.some(question => question.visibility?.hidden || question.visibility?.rules.length) && !preview.skipped.some(question => question.visibility?.hidden || question.visibility?.rules.length) && <p className="text-sm text-gray-500">{translateScreen("interface.long36")}</p>}
                {visibleQuestions.filter(question => Boolean(question.visibility?.hidden || question.visibility?.rules.length) === conditional).map(question => {
                  const expanded = openQuestionIds.includes(question.externalId);
                  const reviewed = reviewedIds.has(question.externalId);
                  const incomplete = questionStatuses.get(question.externalId) === "incomplete";
                  const panelId = `${target?.id}-question-${question.externalId}`;
                  return <div key={question.externalId} className={`rounded border ${expanded ? "border-primary bg-blue-50" : questionIssues.get(question.externalId) ? "border-danger" : ""}`}>
                    <div className="flex items-center gap-3 px-3">
                      <input type="checkbox" aria-label={`Seleccionar pregunta: ${question.text}`} checked={selectedQuestions.includes(question.externalId)} onChange={event => setSelectedQuestions(current => event.target.checked ? [...current, question.externalId] : current.filter(id => id !== question.externalId))} />
                      <button type="button" className="flex min-w-0 flex-1 items-start gap-2 py-3 text-left" aria-expanded={expanded} aria-controls={panelId} onClick={() => setOpenQuestionIds(current => current.includes(question.externalId) ? [] : [question.externalId])}>
                        <span aria-hidden="true" className="shrink-0">{expanded ? "▾" : "▸"}</span>
                        <span className="min-w-0 break-words">
                          <span className="flex flex-wrap items-center gap-2"><span className="text-xs">{t("wizard.section")}: {jotformDisplayText(questionSection(question).label)}</span><span className="text-xs">{t("wizard.type")}: {t(`surveySetup.types.${question.type}`)}</span><Badge color={reviewed ? "green" : incomplete ? "red" : "yellow"}>{reviewed ? t("wizard.reviewed") : incomplete ? t("wizard.incomplete") : t("wizard.pending")}</Badge></span>
                          <span className="block text-sm font-medium">{jotformDisplayText(question.text)}</span>
                        </span>
                      </button>
                      <label className="shrink-0" title={translateScreen("interface.extra41")}><input type="checkbox" role="switch" aria-label={`Revisada: ${question.text}`} checked={reviewed} disabled={!!questionIssues.get(question.externalId)} onChange={event => { const checked = event.target.checked; editQuestion(question, checked); }} /></label>
                    </div>
                    <div id={panelId} tabIndex={-1} hidden={!expanded} className="space-y-2 border-t p-3">
                {expanded && <>
                {question.visibility && (question.visibility.hidden || question.visibility.rules.length > 0) && <QuestionVisibilityRules visibility={question.visibility} questions={configuredQuestions} />}
                {questionIssues.get(question.externalId) && <p className="text-sm text-amber-700">{questionIssues.get(question.externalId)}</p>}
                {!reviewed && !questionIssues.get(question.externalId) && <div className="flex flex-wrap items-center gap-2 text-sm"><span>{translateScreen("interface.long37")}</span><Button size="sm" variant="secondary" onClick={() => editQuestion(question, true)}>{translateScreen("interface.extra41")}</Button></div>}
                {question.sourceContext?.matrix && JSON.stringify(question.sourceContext.matrix) !== JSON.stringify(preview.scoredQuestions.find(item => item.externalId === question.externalId)?.sourceContext?.matrix) && <div role="alert"><p>{translateScreen("interface.long38")}</p><Button size="sm" onClick={() => { const current = preview.scoredQuestions.find(item => item.externalId === question.externalId); if (current) editQuestion({ ...question, sourceContext: current.sourceContext ?? null }); }}>{t("i18nPass.confirmar_pregunta_actual_105")}</Button></div>}
                <div className="grid min-w-0 grid-cols-1 items-start gap-4 sm:grid-cols-2">
                <Dropdown id={`${target?.id}-${question.externalId}-type`} label={t("jotformCatalog.questionType")} value={question.type} disabled={preview.scoredQuestions.find(item => item.externalId === question.externalId)?.type === "OPEN_TEXT"} options={QUESTION_TYPES.map((value) => ({ value, label: t(`surveySetup.types.${value}`) }))} onChange={(value) => editQuestion({ ...question, text: question.text, type: value as SurveySetupQuestion["type"], role: question.role ?? "SCORED", weight: value === "OPEN_TEXT" ? null : question.weight })} />
                <Dropdown id={`${target?.id}-${question.externalId}-role`} label={t("surveySetup.role")} value={question.role ?? "SCORED"} options={QUESTION_ROLES.filter(value => value !== "FILTER" && (question.type !== "OPEN_TEXT" || value !== "SCORED")).map((value) => ({ value, label: t(`surveySetup.roles.${value}`) }))} onChange={(value) => editQuestion({ ...question, text: question.text, type: question.type, role: value as SurveySetupQuestion["role"], weight: value === "SCORED" ? question.weight : null })} />
                </div>
                {question.type === "OPEN_TEXT" && <p className="text-sm">{translateScreen("interface.long39")}</p>}
                {(question.role ?? "SCORED") === "SCORED" && question.type !== "OPEN_TEXT" && <>
                  <div className="grid min-w-0 grid-cols-1 items-start gap-4 sm:grid-cols-2">
                  <Dropdown id={`${target?.id}-${question.externalId}-category`} label={t("surveySetup.weightCategory")} value={question.classification?.category ?? ""} options={[{ value: "", label: translateScreen("interface.extra42") }, ...[...new Set(subcategories.map(item => item.category))].map(value => ({ value, label: value }))]} onChange={value => editQuestion({ ...question, classification: { category: value, subcategory: null } })} />
                  <Dropdown id={`${target?.id}-${question.externalId}-subcategory`} label={translateScreen("scoring.table.subcategory")} error={showStepErrors && !categoriesLoading ? questionCatalogIssue(question, currentCatalog, organizationId, true) ?? undefined : undefined} value={subcategories.find(item => item.category === question.classification?.category && item.subcategory === question.classification?.subcategory)?.value ?? ""} options={[{ value: "", label: t("i18nPass.selecciona_una_subcategoria_106") }, ...subcategories.filter(item => item.category === question.classification?.category).map(item => ({ value: item.value, label: item.subcategory })), { value: "__other__", label: t("i18nPass.otro_agregar_subcategoria_107") }]} disabled={categoriesLoading} onChange={value => { if (value === "__other__") { setNewSubcategoryFor(question.externalId); return; } setNewSubcategoryFor(null); const selected = subcategories.find(item => item.value === value); editQuestion({ ...question, classification: { category: selected?.category ?? "", subcategory: selected?.subcategory ?? null } }); }} />
                  </div>
                  {newSubcategoryFor === question.externalId && organizationId && <SetupSubcategoryOther siteId={siteId} organizationId={organizationId} categories={currentCatalog} onCancel={() => setNewSubcategoryFor(null)} onCreate={category => { setCategoryCatalog(current => ({ ...current, items: [...current.items.filter(item => item.id !== category.id), category] })); editQuestion({ ...question, classification: { category: category.name, subcategory: category.subcategory } }); setNewSubcategoryFor(null); }} />}
                </>}
                {showStepErrors && step === 2 && !categoriesLoading && questionCatalogIssue(question, categoryCatalog.organizationId === organizationId ? categoryCatalog.items : [], organizationId, true) && <p role="alert" className="text-sm text-danger">{questionCatalogIssue(question, categoryCatalog.organizationId === organizationId ? categoryCatalog.items : [], organizationId, true)}</p>}
                {question.weight && ((question.role ?? "SCORED") !== "SCORED" || question.type === "OPEN_TEXT") && <Button variant="secondary" size="sm" onClick={() => editQuestion({ ...question, weight: null })}>{t("surveySetup.removeWeight")}</Button>}
                {!canConfigureAnalysis(question) && <>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={question.isFilter ?? false} disabled={!question.isFilter && (!["control_radio", "control_dropdown", "control_yesno"].includes(question.controlType ?? "") || !question.options.length)} onChange={event => editQuestion({ ...question, isFilter: event.target.checked })} />{translateScreen("interface.long40")}</label>
                {step === 2 && question.isFilter && <div className="space-y-2">
                  <p className="text-sm">{translateScreen("interface.long41")}</p>
                  {question.options.map((value, optionIndex) => <TextField key={value} id={`${target?.id}-${question.externalId}-filter-${optionIndex}`} label={`${t("surveySetup.filterLabel")}: ${jotformDisplayText(value)}`} value={question.optionLabels?.find((item) => item.value === value)?.label ?? value} maxLength={200} onChange={(event) => editQuestion({ ...question, optionLabels: [...(question.optionLabels ?? []).filter((item) => item.value !== value && question.options.includes(item.value)), ...(event.target.value.trim() ? [{ value, label: event.target.value }] : [])] })} />)}
                </div>}
                </>}
                {step === 2 && question.role === "MOMENT" && <div className={`space-y-2 ${incompleteQuestionMoment(question) ? "rounded border border-danger p-3" : ""}`}>
                  <p className="text-sm">{translateScreen("interface.long42")}</p>
                  <p className="text-sm">{translateScreen("interface.long43")}</p>
                  {question.options.map((option, optionIndex) => <Dropdown key={option} id={`${target?.id}-${question.externalId}-moment-${optionIndex}`} label={jotformDisplayText(option)} value={question.momentMappings?.find((mapping) => mapping.value === option)?.moment ?? ""} options={[{ value: "", label: t("surveySetup.select") }, ...(["PRE", "POST"] as const).map((value) => ({ value, label: t(`surveySetup.moments.${value}`) }))]} onChange={(value) => editQuestion({ ...question, role: "MOMENT", momentMappings: [...(question.momentMappings ?? []).filter((mapping) => mapping.value !== option && question.options.includes(mapping.value)), ...(value ? [{ value: option, moment: value as "PRE" | "POST" | "POST_POST" }] : [])] })} />)}
                </div>}
                </>}
                    </div>
                  </div>;
                })}
                {conditional && preview.skipped.filter(question => question.visibility?.hidden || question.visibility?.rules.length).map((question, index) => {
                  const key = `skipped:${index}`;
                  const expanded = openQuestionIds.includes(key);
                  const panelId = `${target?.id}-skipped-question-${index}`;
                  return <div key={key} className="rounded border">
                    <div className="flex items-center gap-3 px-3">
                      <button type="button" className="flex min-w-0 flex-1 items-start gap-2 py-3 text-left" aria-expanded={expanded} aria-controls={panelId} onClick={() => setOpenQuestionIds(current => current.includes(key) ? [] : [key])}>
                        <span aria-hidden="true" className="shrink-0">{expanded ? "▾" : "▸"}</span>
                        <span className="min-w-0 break-words"><span className="flex flex-wrap items-center gap-2"><span className="text-xs">{translateScreen("interface.long44")}</span><Badge color="yellow">{translateScreen("surveyGroups.coverageMissing")}</Badge></span><span className="block text-sm font-medium">{jotformDisplayText(question.text || "Pregunta sin texto")}</span></span>
                      </button>
                      <input type="checkbox" role="switch" aria-label={`Revisada: ${jotformDisplayText(question.text || "Pregunta sin texto")}`} checked={false} disabled />
                    </div>
                    <div id={panelId} tabIndex={-1} hidden={!expanded} className="space-y-2 border-t p-3">
                      {expanded && <>{question.visibility && <QuestionVisibilityRules visibility={question.visibility} questions={configuredQuestions} />}<p className="text-sm text-amber-700">{question.reason}{t("translationFragments.originControl")}{" "}{question.type}{t("translationFragments.structureReview")}</p></>}
                    </div>
                  </div>;
                })}
              </section>)}


              {step === 2 && !!preview.conditionWarnings?.length && <div role="alert" className="rounded border border-amber-300 p-3 text-sm"><p>{t("i18nPass.hay_condiciones_de_jotform_pendientes_de_revi_108")}</p><ul>{preview.conditionWarnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></div>}
              {invalidFilter && <p role="alert" className="text-sm text-danger">{t("surveySetup.filterInvalid")}</p>}
              {step >= 3 && instrumentKind !== "CQS" && !catalogQuestionsReady && <p role="alert" className="text-sm text-danger">{translateScreen("interface.long45")}</p>}
              {showStepErrors && step === 3 && !weightsReady && <p role="alert" className="text-sm text-danger">{translateScreen("interface.long46")}</p>}
              {showStepErrors && step === 4 && !scoringReady && <p role="alert" className="text-sm text-danger">{translateScreen("interface.long47")}</p>}
              {showStepErrors && step === 2 && contextIssues.map(issue => <p key={issue} role="alert" className="text-sm text-danger">{issue}</p>)}
              {showStepErrors && (multipleMoments || incompleteMoment) && <p role="alert" className="text-sm text-danger">{t("surveySetup.momentIncomplete")}</p>}
              {multipleActivities && <p role="alert" className="text-sm text-danger">{t("surveySetup.oneActivity")}</p>}
              {multipleSchools && <p role="alert" className="text-sm text-danger">{t("surveySetup.oneSchool")}</p>}
              {multipleIdentifiers && <p role="alert" className="text-sm text-danger">{t("surveySetup.oneIdentifier")}</p>}
              {staleEdits.length > 0 && <div role="alert" className="text-sm text-danger">
                <p>{t("surveySetup.staleQuestions")}</p>
                <ul>{staleEdits.map((edit) => <li key={edit.externalId}>{edit.text}</li>)}</ul>
                <Button variant="secondary" onClick={() => { setQuestionEdits((previous) => previous.filter((edit) => !staleEdits.some((stale) => stale.externalId === edit.externalId))); setSavedMessage(false); }}>{t("surveySetup.removeStale")}</Button>
              </div>}
            </div>}
            {preview && <p className="text-sm text-gray-600">{preview.scoredQuestions.filter(question => !question.sourceContext?.matrixParent).length} {t("jotformCatalog.previewQuestions")} · {preview.catalogMatches.length} {t("jotformCatalog.previewCatalog")}</p>}
          </fieldset> : <>
            <p className="text-sm font-medium">{instrumentName}</p>
            {activityType && <p className="text-sm">{t("surveySetup.activityType")}: {activityType}</p>}
            {description && <p className="whitespace-pre-wrap text-sm">{description}</p>}
            <p className="text-sm">{t("translationFragments.instrumentType")}{" "}{kindOptions.find(option => option.value === instrumentKind)?.label}</p>
            <p className="text-sm">{sites.find((site) => site.id === siteId)?.name} · {programName}</p>
            <p className="text-sm text-gray-600">{t("jotformCatalog.reviewHint")}</p>
            {setup?.activeVersion && <section className="rounded border p-3"><h3 className="font-semibold">{t("translationFragments.changesSince")}{" "}{setup.activeVersion.version}</h3><ul className="list-inside list-disc text-sm">{configurationChanges(setup.activeVersion.draft, { ...setup.draft, ...currentDraft, questions: configuredQuestions, matrixDefaults: [], scoringWeightsVersion: 4, analysisWeights }).map((change, index) => <li key={index}>{change}</li>)}</ul><p className="text-sm">{translateScreen("interface.long48")}</p></section>}
            <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">{translateScreen("interface.long49")}</p>

            <p className="text-sm">{setup?.activeVersion ? "La nueva versión se sincronizará automáticamente cada 6 horas; los cursos conservan su versión hasta que decidas actualizarlos." : "Al asociar se migrarán automáticamente las respuestas y se sincronizarán cada 6 horas."}</p>
            {preview && <>
              {instrumentKind !== "CQS" && <AnalysisWeightsSummary instrumentMode questions={configuredQuestions} weights={analysisWeights} includeIaa={includeIaa} />}
              <SurveySetupReview questions={configuredQuestions} quality={instrumentKind === "CQS"} />
              {currentDraft && <InstrumentConfigDownload draft={{ ...currentDraft, questions: configuredQuestions, analysisWeights, matrixDefaults: [] }} questions={configuredQuestions} categories={currentCatalog} siteName={selectedSite?.name ?? "sitio"} disabled={saving || categoriesLoading || !!categoryError} />}
              {preview.catalogMatches.length > 0 && <div>
                <Label>{t("jotformCatalog.previewCatalog")}</Label>
                <ul className="list-inside list-disc text-sm">{preview.catalogMatches.map((field) => <li key={field.key}>{jotformDisplayText(field.label)}: {field.options.map(jotformDisplayText).join(", ") || "—"}</li>)}</ul>
              </div>}
              {preview.skipped.length > 0 && <div className="rounded border border-amber-300 p-3 text-sm">
                <p>{t("jotformCatalog.skippedWarning")}</p>
                <ul className="list-inside list-disc">{preview.skipped.map((question, index) => <li key={`${question.externalId}:${index}`}>{jotformDisplayText(question.text || question.externalId)} ({question.type}){question.reason ? ` — ${question.reason}` : ""}</li>)}</ul>
              </div>}
            </>}
          </>}
          {!preview && !previewError && <Skeleton />}
          {previewError && <div role="alert" className="text-sm text-danger"><p>{previewError}</p>
            <Button variant="secondary" size="sm" onClick={() => setPreviewRevision((value) => value + 1)}>{t("jotformCatalog.retry")}</Button></div>}
        </div></Card>
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 rounded border bg-white p-3 shadow-lg">
          {step > 1 && <Button variant="ghost" disabled={saving} onClick={closeModal}>{t("i18nPass.cerrar_asistente_109")}</Button>}
          {step > 1 && <Button variant="secondary" disabled={saving} onClick={() => setStep((instrumentKind === "CQS" ? step === 5 ? 3 : 1 : step - 1) as SetupStep)}>{t("i18nPass.atras_110")}</Button>}
          {step < 5 ? <>
            <Button variant="secondary" disabled={!setup || !preview || saving || invalidQuestions || !dirty} onClick={() => void saveDraft()}>{t("surveySetup.saveDraft")}</Button>
            <Button loading={saving} disabled={!setup || !preview || saving} onClick={() => void saveAndContinue()}>{t(step === 4 || instrumentKind === "CQS" && step === 3 ? "jotformCatalog.review" : "surveySetup.continue")}</Button>
          </> : <Button disabled={!canContinue} loading={saving} onClick={() => void associate()}>{setup?.activeVersion ? `Activar versión ${setup.activeVersion.version + 1}` : t("unregistered.associate")}</Button>}
      </div>
    </section>}
      <Modal open={bulkEditor} title={t("i18nPass.editar_preguntas_seleccionadas_47")} onClose={() => setBulkEditor(false)} width="60rem" footer={<><Button variant="secondary" onClick={() => setBulkEditor(false)}>{translateScreen("unregistered.cancel")}</Button><Button disabled={(!bulkType && !bulkRole && !bulkCategory && !bulkReview) || !!bulkResult.error || !bulkResult.changed.length} onClick={() => setBulkConfirm(true)}>{t("i18nPass.revisar_cambios_48")}</Button></>}>
        <p className="mb-3">{t("translationFragments.selected")}{" "}{selectedQuestions.length}{t("translationFragments.blankFields")}</p>
        <div className="space-y-3"><Dropdown label={translateScreen("jotformCatalog.questionType")} value={bulkType} options={[{ value: "", label: t("i18nPass.conservar_tipo_111") }, ...QUESTION_TYPES.map(value => ({ value, label: t(`surveySetup.types.${value}`) }))]} onChange={setBulkType} /><Dropdown label={t("i18nPass.nuevo_rol_112")} value={bulkRole} options={[{ value: "", label: t("i18nPass.conservar_rol_113") }, ...QUESTION_ROLES.filter(value => value !== "FILTER").map(value => ({ value, label: t(`surveySetup.roles.${value}`) }))]} onChange={setBulkRole} /><Dropdown label={t("i18nPass.nueva_categoria_subcategoria_114")} value={bulkCategory} options={[{ value: "", label: t("i18nPass.conservar_categoria_115") }, ...subcategories.map(item => ({ value: item.value, label: `${item.category} / ${item.subcategory}` }))]} onChange={setBulkCategory} /><Dropdown label={t("i18nPass.estado_de_revision_116")} value={bulkReview} options={[{ value: "", label: t("i18nPass.conservar_estado_de_revision_117") }, { value: "reviewed", label: t("i18nPass.marcar_revisadas_si_estan_completas_118") }, { value: "pending", label: t("i18nPass.marcar_pendientes_119") }]} onChange={setBulkReview} /></div>
        {bulkResult.error && <p role="alert" className="mt-3 text-danger">{bulkResult.error}</p>}
        <p className="mt-3 text-sm">{bulkResult.changed.length}{" "}{t("translationFragments.compatible")}{" "}{bulkResult.pending}{" "}{t("translationFragments.willBePending")}{" "}{bulkResult.skipped}{" "}{t("translationFragments.incompatibleUnchanged")}</p><ul className="mt-3 max-h-48 list-disc overflow-y-auto pl-5 text-sm">{configuredQuestions.filter(question => selectedQuestions.includes(question.externalId)).map(question => <li key={question.externalId}>{jotformDisplayText(question.text)}</li>)}</ul>
      </Modal>
      <Modal open={bulkConfirm} title={t("i18nPass.confirmar_cambios_masivos_51")} onClose={() => setBulkConfirm(false)} footer={<><Button variant="secondary" onClick={() => setBulkConfirm(false)}>{t("i18nPass.volver_52")}</Button><Button onClick={applySelectedChanges}>{t("i18nPass.confirmar_cambios_53")}</Button></>}><p>{t("translationFragments.willModify")}{" "}{bulkResult.changed.length}{" "}{t("translationFragments.questionChanges")}</p></Modal>
      <Modal open={progressForm !== null} title={t("i18nPass.actualizacion_de_versiones_anteriores_120")} onClose={() => setProgressForm(null)}>
        {progressError && <p role="alert">{progressError}</p>}
        {versionProgress ? <div role="status" className="space-y-2"><p>{versionProgress.state === "FINISHED" ? "Finalizada" : versionProgress.state === "INTERRUPTED" ? "Interrumpida; puedes reintentar." : "En curso o pendiente de verificar si se interrumpió."}</p><p>{t("translationFragments.processed")}{" "}{versionProgress.processed} de {versionProgress.total}. {versionResult(versionProgress)}</p><p>{translateScreen("interface.long50")} {new Date(versionProgress.lastUpdate).toLocaleString("es")}</p><p>{translateScreen("interface.long51")}</p></div> : !progressError && <p role="status">{translateScreen("interface.long52")}</p>}
      </Modal>
      <Modal open={confirmExit} title={translateScreen("interface.extra35")} onClose={() => setConfirmExit(false)} footer={<><Button variant="secondary" onClick={() => setConfirmExit(false)}>{translateScreen("interface.extra36")}</Button><Button onClick={() => { setConfirmExit(false); setTarget(null); }}>{translateScreen("interface.extra37")}</Button></>}>
        <p>{translateScreen("interface.extra38")}</p>
      </Modal>
      <Modal open={migration !== null} title={t("jotformCatalog.refreshResponses")} onClose={() => { if (!migration?.running) setMigration(null); }} footer={!migration?.running && <>
        {migration?.definitionId && <Button onClick={() => { if (!submitting.current) { submitting.current = true; void runMigration(migration.definitionId).finally(() => { submitting.current = false; }); } }}>{t("jotformCatalog.refreshResponsesNow")}</Button>}
        <Button onClick={() => setMigration(null)}>{translateScreen("modal.close")}</Button>
      </>}>
        <p role="status" aria-live="polite" aria-busy={migration?.running}>{migration?.message}</p>
        <p className="mt-3 text-sm">{t("jotformCatalog.refreshResponsesHelp")}</p>
        <p className="mt-3 text-sm text-gray-600">{migrationAutoSync ? t("migration.enabled") : t("migration.disabled")}</p>
      </Modal>
    </>
  );
}
