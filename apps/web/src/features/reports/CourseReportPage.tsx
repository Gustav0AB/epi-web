import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { Skeleton } from "@epi/ui";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { COURSE_REPORT_DRAFT_NOTICE, CourseReportContentSchema, CourseReportDraftSchema, courseResponseCoverage, type CourseReportPublicationsPage, type CourseReportDraft, type CourseReportDraftDto, type CourseResultsDto, type CourseComplementResultsDto } from "@epi/shared";
import { Button, Card, Label, Modal, Table } from "@epi/ui";
import { useAuthStore } from "../../store/auth.store";
import { surveyApi } from "../surveys/api";
import { ReportRenderer } from "./components/ReportRenderer";
import { buildCourseReportPreview } from "./course-report-preview";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";
export function CourseReportPage() {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const navigate = useNavigate();
  const sequence = useRef(0);
  const role = useAuthStore(state => state.currentUser?.role);
  const [quality, setQuality] = useState<CourseComplementResultsDto[]>([]);
  const [history,setHistory] = useState<CourseReportPublicationsPage | null>(null);
  const [confirmPublish,setConfirmPublish] = useState(false);
  const [showHistory,setShowHistory] = useState(false);
  const [published,setPublished] = useState<string | null>(null);
  const { id } = useParams(); const [stored,setStored] = useState<CourseReportDraftDto | null>(null); const [draft,setDraft] = useState<CourseReportDraft | null>(null); const [result,setResult] = useState<CourseResultsDto | null>(null);
  useEffect(() => setPublished(null),[id]);
  const [error,setError] = useState<string | null>(null); const [busy,setBusy] = useState(false); const [saved,setSaved] = useState(false); const [refresh,setRefresh] = useState(0);
  useEffect(() => { ++sequence.current; setBusy(false); setSaved(false); let cancelled = false; setStored(null); setDraft(null); setResult(null); setQuality([]); setError(null); setHistory(null); setConfirmPublish(false);
    if (id) void Promise.all([surveyApi.courseReportDraft(id),surveyApi.courseReportHistory(id),surveyApi.courseResults(id), surveyApi.courseEdition(id).then(detail => Promise.all(detail.instruments.filter(item => item.kind === "CQS" && item.linked).map(item => surveyApi.courseComplementResults(id, item.id))))]).then(([value,publications,results,qualityResults]) => { if (!cancelled) { if (results.revision !== value.revision) throw new Error("El curso cambió. Recarga el borrador antes de continuar."); setStored(value); setDraft({ ...value.draft, templateKey: "course-impacts-general", from: undefined, to: undefined }); setHistory(publications); setResult(results); setQuality(qualityResults); } }).catch(error => { if (!cancelled) setError(error instanceof Error ? error.message : "No se pudo abrir el borrador"); });
    return () => { cancelled = true; ++sequence.current; };
  },[id,refresh]);
  async function save() {
    if (!id || !draft || !stored) return; const request = sequence.current; setBusy(true); setError(null); setSaved(false);
    try { const value = await surveyApi.saveCourseReportDraft(id,stored.revision,draft); if (request !== sequence.current) return; setStored(value); setDraft(value.draft); setSaved(true); }
    catch(error) { if (request === sequence.current) setError(error instanceof Error ? error.message : "No se pudo guardar; se conservaron tus cambios"); } finally { if (request === sequence.current) setBusy(false); }
  }
  async function preview() {
    if (!id || !draft || !stored) return; const request = sequence.current; setBusy(true); setError(null); setResult(null);
    try { const query = new URLSearchParams({ ...(draft.from ? { from: draft.from } : {}), ...(draft.to ? { to: draft.to } : {}) }); const value = await surveyApi.courseResults(id,`?${query}`);
      if (request !== sequence.current) return;
      if (value.revision !== stored.revision) throw new Error("El curso cambió. Conserva tus textos y recarga el borrador antes de continuar."); setResult(value);
    } catch(error) { if (request === sequence.current) setError(error instanceof Error ? error.message : "No se pudo generar la vista previa"); } finally { if (request === sequence.current) setBusy(false); }
  }
  async function publish() {
    if (!id || !stored || !result || !history) return;
    const request = sequence.current; setBusy(true); setError(null);
    try {
      const publication = await surveyApi.completeCourse(id,stored.revision,history.rows[0]?.version ?? 0,draft?.categories);
      if (request !== sequence.current) return;
      setPublished(publication.id); setConfirmPublish(false); setRefresh(value => value+1);
    } catch(error) { if (request === sequence.current) { setError(error instanceof Error ? error.message : "No se pudo publicar; recarga y revisa el curso"); setConfirmPublish(false); } }
    finally { if (request === sequence.current) setBusy(false); }
  }
  function editContent(key: string, value: string) {
    setDraft(current => current ? { ...current, textContent: { ...current.textContent, [key]: value } } : current);
    setSaved(false);
  }
  function editImage(key: string, file: File) {
    setError(null);
    if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError("Selecciona una imagen JPG o PNG de hasta 5 MB."); return;
    }
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === "string" && CourseReportContentSchema.safeParse({ [key]: reader.result }).success) editContent(key, reader.result); else setError("El archivo no es una imagen JPG o PNG válida."); };
    reader.onerror = () => setError("No se pudo leer la imagen. Inténtalo de nuevo.");
    reader.readAsDataURL(file);
  }
  const document = result && draft ? buildCourseReportPreview(result,draft, false, quality) : null;
  const coverage = result ? (["Pre", "Post"] as const).map(moment => {
    const expected = moment === "Pre" ? result.expectedParticipantsPre : result.expectedParticipantsPost;
    const admitted = moment === "Pre" ? result.preReceipts : result.postReceipts;
    return { moment, expected, admitted, ...courseResponseCoverage(admitted, expected) };
  }) : [];
  const adequate = coverage.length === 2 && coverage.every(row => row.meetsThreshold);
  return <div className="space-y-4"><Label variant="title">{translateScreen("interface.extra73")}</Label><Button variant="ghost" onClick={() => navigate("/reports")}>{translateScreen("i18nPass.volver_a_reportes_64")}</Button><p className="rounded border border-amber-500 p-3">{COURSE_REPORT_DRAFT_NOTICE}</p>
    {error && <p role="alert" className="text-danger">{error}</p>}{!stored && !error && <Skeleton />}
    {document && result && <><p className="text-sm">{translateScreen("i18nPass.vista_previa_selecciona_una_imagen_o_edita_lo_65")}</p><ReportRenderer template={document.template} data={document.data} mode="interactive" {...(!busy ? { editContent, editImage } : {})} /></>}
    {draft && stored && <Card><fieldset disabled={busy}><p>{translateScreen("surveyGroups.review")} {stored.revision} · {stored.savedAt ? `Guardado: ${new Date(stored.savedAt).toLocaleString("es")}` : "Aún no guardado"}{sgeTranslate("translationFragments.reportTemplate")}</p>
      <p className="my-3 text-sm">{translateScreen("i18nPass.edita_los_textos_y_selecciona_las_imagenes_di_66")}</p>
      <div className="flex flex-wrap gap-3"><Button disabled={busy || !CourseReportDraftSchema.safeParse(draft).success} onClick={() => void save()}>{translateScreen("surveySetup.saveDraft")}</Button><Button variant="secondary" disabled={busy || !CourseReportDraftSchema.safeParse(draft).success} onClick={() => void preview()}>{translateScreen("i18nPass.actualizar_vista_previa_67")}</Button><Button variant="secondary" disabled={busy} onClick={() => { if (window.confirm("Recargar descartará los cambios de texto no guardados. ¿Continuar?")) { setSaved(false); setRefresh(value => value+1); } }}>{translateScreen("i18nPass.recargar_borrador_68")}</Button>{(role === "system_admin" || role === "org_admin") && <Button disabled={busy || !adequate || !history || !stored.savedAt || JSON.stringify(draft) !== JSON.stringify(stored.draft)} onClick={() => setConfirmPublish(true)}>{translateScreen("interface.extra9")}</Button>}</div>{!adequate && result && <p className="mt-2 text-sm">{translateScreen("i18nPass.para_publicar_revisa_la_cobertura_pre_y_post_69")}</p>}{saved && <p role="status">{translateScreen("i18nPass.borrador_guardado_no_se_publico_ni_se_modific_70")}</p>}{busy && <p role="status">{translateScreen("i18nPass.procesando_71")}</p>}
    </fieldset></Card>}
    {published && <p role="status">{sgeTranslate("languageAudit.254")}{" "}<Link className="sge-action-link" to={`/reports/${encodeURIComponent(published)}`}>{translateScreen("i18nPass.abrir_version_publicada_73")}</Link></p>}
    <Button variant="secondary" disabled={!history} onClick={() => setShowHistory(true)}>{translateScreen("i18nPass.historial_de_publicaciones_74")}</Button>
    <Modal open={showHistory} title={translateScreen("i18nPass.historial_de_publicaciones_de_aprendizaje_75")} onClose={() => setShowHistory(false)} width="60rem">{history && <><p className="mb-3 text-sm">{translateScreen("i18nPass.cada_version_conserva_resultados_contenido_y_76")}</p><Table rows={history.rows} keyExtractor={row => row.id} emptyText={translateScreen("i18nPass.este_curso_aun_no_tiene_publicaciones_77")} columns={[{ key: "version", header: translateScreen("reportAssignments.table.version") },{ key: "createdAt", header: translateScreen("interface.extra3"), render: row => new Date(row.createdAt).toLocaleString("es") },{ key: "open", header: translateScreen("interface.extra4"), render: row => <Link className="sge-action-link" to={`/reports/${encodeURIComponent(row.id)}`}>{sgeTranslate("languageAudit.255")}{" "}{row.version}</Link> }]} /><Link className="sge-action-link" to="/reports">{translateScreen("i18nPass.consultar_publicaciones_autorizadas_78")}</Link></>}</Modal>
    <Modal open={confirmPublish} width="60rem" title={translateScreen("interface.extra9")} onClose={() => { if (!busy) setConfirmPublish(false); }} footer={<><Button variant="secondary" disabled={busy} onClick={() => setConfirmPublish(false)}>{translateScreen("unregistered.cancel")}</Button><Button loading={busy} onClick={() => void publish()}>{translateScreen("i18nPass.confirmar_publicacion_79")}</Button></>}><p>{sgeTranslate("languageAudit.256")}</p><p className="mt-3">{sgeTranslate("languageAudit.257")}{" "}{result?.name}{sgeTranslate("translationFragments.expectedPre")}{" "}{result?.expectedParticipantsPre ?? "Sin definir"}; Post: {result?.expectedParticipantsPost ?? "Sin definir"}. Pre: {result?.preReceipts ?? "—"}. Post: {result?.postReceipts ?? "—"}.</p><p className="mt-3">{translateScreen("i18nPass.puedes_publicar_aprendizaje_sin_cqs_los_resul_80")}</p></Modal>

  </div>;
}
