import { useAuthStore } from "../../store/auth.store";
import { RefreshInstrumentData } from "./RefreshInstrumentData";
import { jotformDisplayText } from "./jotform-display";
import { useI18n } from "../../lib/i18n";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Modal, Skeleton, Table, TextField } from "@epi/ui";
import type { CourseComplementResultsDto } from "@epi/shared";
import { surveyApi } from "./api";
import { formatDisplayNumber } from "../../shared/format-number";
import { ComplementResultsView } from "./ComplementaryInstrumentsPage";

export function CourseQualityResults({ courseId, completed = false, onChanged }: { courseId: string | undefined; completed?: boolean; onChanged?: () => void }) {
  const { t } = useI18n();
  const role = useAuthStore(state => state.currentUser?.role);
  const [correction, setCorrection] = useState<{ definitionId: string; row: CourseComplementResultsDto["distributions"][number] } | null>(null);
  const [correctionScope, setCorrectionScope] = useState<"course" | "instrument">("course");
  const [correctionPositive, setCorrectionPositive] = useState("");
  const [correctionInverse, setCorrectionInverse] = useState(true);
  const [correctionMappings, setCorrectionMappings] = useState<Record<string, string>>({});
  const [correctionBusy, setCorrectionBusy] = useState(false);
  const [correctionError, setCorrectionError] = useState("");
  const [savingQuote, setSavingQuote] = useState(false);
  const [pending, setPending] = useState<Awaited<ReturnType<typeof surveyApi.pendingCourseCqs>> | null>(null);
  const [pendingOpen, setPendingOpen] = useState(false);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [pendingSearch, setPendingSearch] = useState("");
  const [selectedInstrument, setSelectedInstrument] = useState("");
  const [pendingDate, setPendingDate] = useState("");
  const [unlinkId, setUnlinkId] = useState<string | null>(null);
  const [unlinkInstrument, setUnlinkInstrument] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [quoteMessage, setQuoteMessage] = useState<string | null>(null);
  const [courseInstructors, setCourseInstructors] = useState<{ id: string; name: string }[]>([]);
  const [results, setResults] = useState<CourseComplementResultsDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true; setResults(null); setCourseInstructors([]); setError(null);
    if (!courseId) { setResults([]); return; }
    void Promise.all([surveyApi.courseEdition(courseId), surveyApi.pendingCourseCqs(courseId), surveyApi.syncCourseCqsInstructors(courseId)]).then(async ([detail, pendingGroups, synced]) => {
      const rows = await Promise.all(detail.instruments.filter(item => item.kind === "CQS" && item.linked).map(item => surveyApi.courseComplementResults(courseId, item.id)));
      if (active) { setResults(rows); setPending(pendingGroups); setCourseInstructors(synced.instructors); }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : t("cqs.loadError")); });
    return () => { active = false; };
  }, [courseId, reload]);
  async function selectQuote(item: { name: string | null; text: string }) {
    if (!courseId || savingQuote || completed) return;
    setSavingQuote(true); setQuoteMessage(null); setError(null);
    try {
      const current = await surveyApi.courseReportDraft(courseId);
      const cleanQuote = jotformDisplayText(item.text);
      const studentQuote = item.name ? `${cleanQuote}\n— ${jotformDisplayText(item.name)}` : cleanQuote;
      if (studentQuote.length > 5000) throw new Error(t("cqs.quoteTooLong"));
      await surveyApi.saveCourseReportDraft(courseId, current.revision, { ...current.draft, textContent: { ...current.draft.textContent, studentQuote } });
      setQuoteMessage(t("cqs.quoteSaved")); onChanged?.();
    } catch (reason) { setQuoteMessage(reason instanceof Error ? reason.message : t("cqs.quoteError")); }
    finally { setSavingQuote(false); }
  }
  async function attachGroup() {
    if (!courseId || !pending || attaching) return;
    const groups = pending.groups.filter(item => selectedGroups.includes(item.id)); if (!groups.length) return;
    setAttaching(true); setAttachError(null);
    try { await surveyApi.attachPendingCourseCqs(courseId, { groups: groups.map(group => ({ groupId: group.id, signature: group.signature, expectedCount: group.count })), expectedRevision: pending.revision }); setPendingOpen(false); setSelectedGroups([]); setReload(value => value + 1); onChanged?.(); }
    catch (reason) { setAttachError(reason instanceof Error ? reason.message : t("cqs.attachError")); }
    finally { setAttaching(false); }
  }
  async function unlinkGroup() {
    const group = pending?.linkedGroups.find(item => item.id === unlinkId);
    if (!courseId || !pending || (!group && !unlinkInstrument) || attaching) return;
    setAttaching(true); setAttachError(null);
    try { if (group) await surveyApi.unlinkCourseCqs(courseId, { expectedRevision: pending.revision, groups: [{ groupId: group.id, signature: group.signature, expectedCount: group.count }] }); else await surveyApi.setCourseInstrument(courseId, pending.revision, unlinkInstrument!, false); setUnlinkId(null); setUnlinkInstrument(null); setReload(value => value + 1); onChanged?.(); }
    catch (reason) { setAttachError(reason instanceof Error ? reason.message : t("cqs.attachError")); }
    finally { setAttaching(false); }
  }
  async function saveCorrection() {
    if (!courseId || !pending || !correction?.row.externalId || correctionBusy) return;
    setCorrectionBusy(true); setCorrectionError("");
    try {
      await surveyApi.saveCqsResultCorrection(courseId, correction.definitionId, correction.row.externalId, {
        expectedRevision: pending.revision, scope: correctionScope,
        ...(correction.row.reportUse === "recommendation" ? { favorableOptions: [correctionPositive] } : { inverse: correctionInverse }),
        responseMappings: Object.fromEntries(Object.entries(correctionMappings).filter(([, value]) => value)),
      });
      setCorrection(null); setReload(value => value + 1); onChanged?.();
    } catch (reason) { setCorrectionError(reason instanceof Error ? reason.message : t("cqs.correctionError")); }
    finally { setCorrectionBusy(false); }
  }
  if (error) return <p role="alert" className="text-danger">{error}</p>;
  if (!results) return <Skeleton />;

  const normalizedSearch = pendingSearch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
  const filteredPending = (pending?.groups ?? []).filter(group => group.definitionId === selectedInstrument && (!pendingDate || group.date === pendingDate) && [group.group, group.instrument, group.date, ...group.instructors].some(value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().includes(normalizedSearch)));
  const recommended = (pending?.groups ?? []).filter(group => group.recommended);
  const issueText = (code: string) => ({ school_missing: t("cqs.match_school_missing"), school_mismatch: t("cqs.match_school_mismatch"), activity_mismatch: t("cqs.match_activity_mismatch"), date_mismatch: t("cqs.match_date_mismatch"), mapping_missing: t("cqs.match_mapping_missing"), unresolved_answers: t("cqs.match_unresolved_answers") }[code] ?? code);
  const selectGroup = (id: string, checked: boolean) => setSelectedGroups(current => checked ? (pending?.manuallyGrouped ? [...current, id] : [id]) : current.filter(value => value !== id));
  const groupColumns = [
    { key: "select", header: t("i18nPass.seleccionar_6"), render: (group: NonNullable<typeof pending>["groups"][number]) => <input type={pending?.manuallyGrouped ? "checkbox" : "radio"} name={pending?.manuallyGrouped ? undefined : "cqs-group"} aria-label={`${t("i18nPass.seleccionar_6")} ${group.group}, ${group.date}`} checked={selectedGroups.includes(group.id)} onChange={event => selectGroup(group.id, event.target.checked)} /> },
    { key: "group", header: t("i18nPass.grupo_7"), render: (group: NonNullable<typeof pending>["groups"][number]) => <span>{group.group}<span className="block text-xs text-gray-500">{group.instrument}</span>{group.sourceCourse && <span className="block text-xs text-amber-700">{t("cqs.moveFromDraft").replace("{course}", group.sourceCourse)}</span>}{group.matchIssues.map(issue => <span key={issue} className="block text-xs text-amber-700">{issueText(issue)}</span>)}</span> },
    { key: "date", header: t("i18nPass.fecha_8") }, { key: "count", header: t("i18nPass.numero_de_respuestas_9") }, { key: "instructors", header: t("i18nPass.instructores_10"), render: (group: NonNullable<typeof pending>["groups"][number]) => group.instructors.join(", ") || t("i18nPass.unidentified") },
  ];
  const missingRecommendation = results.filter(result => !result.distributions.some(row => row.reportUse === "recommendation"));
  const diagnosticRows = results.flatMap(result => result.distributions
    .filter(row => ["overall_satisfaction", "activity_satisfaction", "recommendation", "instructor_satisfaction"].includes(row.reportUse ?? "") && (row.invalid > 0 || row.proposal == null))
    .map(row => ({ definitionId: result.definitionId, instrument: result.instrument, row })));
  const topActivities = results.flatMap(result => result.distributions.filter(row => row.reportUse === "activity_satisfaction" && row.proposal?.percentage != null).map(row => ({ id: `${result.definitionId}-${row.id}`, name: jotformDisplayText(row.text), proposal: row.proposal! }))).sort((a, b) => b.proposal.percentage! - a.proposal.percentage! || a.name.localeCompare(b.name)).slice(0, 5);
  return <div className="space-y-4"><RefreshInstrumentData courseId={courseId ?? ""} kind="CQS" definitionIds={results.map(result => result.definitionId)} onChanged={() => { setReload(value => value + 1); onChanged?.(); }} />{!completed && (!!pending?.manuallyGrouped || !pending?.linkedGroups.length) && <Button variant="secondary" onClick={() => { setAttachError(null); setPendingOpen(true); }}>{t("i18nPass.agregar_instrumento_1")}</Button>}
  <Modal open={pendingOpen} title={t("i18nPass.agregar_instrumento_de_satisfaccion_2")} onClose={() => { if (!attaching) setPendingOpen(false); }} width="60rem" footer={<><Button variant="secondary" disabled={attaching} onClick={() => setPendingOpen(false)}>{t("i18nPass.cancelar_3")}</Button><Button disabled={!selectedGroups.length || attaching || selectedGroups.length > 100 || (pending?.groups.filter(group => selectedGroups.includes(group.id)).reduce((sum, group) => sum + group.count, 0) ?? 0) > 5000} loading={attaching} onClick={() => void attachGroup()}>{t("i18nPass.confirmar_4")}</Button></>}>{attachError && <p role="alert" className="mb-3 text-danger">{attachError}</p>}<p className="mb-3 text-sm">{t("cqs.chooseGroups")}</p><h3 className="mb-2 font-semibold">{t("cqs.recommended")}</h3>{recommended.length ? <Table rows={recommended} keyExtractor={group => group.id} pageSize={5} columns={groupColumns} /> : <p className="mb-3 text-sm">{t("cqs.noRecommendations")}</p>}<h3 className="mb-2 mt-4 font-semibold">{t("cqs.browseInstruments")}</h3><label className="mb-3 block text-sm">{t("cqs.instrumentLabel")}<select className="mt-1 block w-full rounded border border-gray-300 bg-white p-2" value={selectedInstrument} onChange={event => setSelectedInstrument(event.target.value)}><option value="">{t("cqs.selectInstrument")}</option>{pending?.instruments.map(item => <option key={item.id} value={item.id}>{item.title} · v{item.version}{item.program ? ` · ${item.program}` : ""}</option>)}</select></label><div className="mb-3"><TextField type="date" label={t("cqs.filterDate")} value={pendingDate} onChange={event => setPendingDate(event.target.value)} /></div>{selectedInstrument && !filteredPending.length && <p className="my-3 text-sm">{pendingDate || normalizedSearch ? t("cqs.noGroupsForFilters") : t("cqs.noAvailableGroups")}</p>}<p className="mb-2 text-sm" role="status">{t("cqs.selectedGroups").replace("{count}", String(selectedGroups.length)).replace("{responses}", String(pending?.groups.filter(group => selectedGroups.includes(group.id)).reduce((sum, group) => sum + group.count, 0) ?? 0))}</p>{!!selectedGroups.length && <ul className="mb-3 list-disc pl-5 text-sm">{pending?.groups.filter(group => selectedGroups.includes(group.id)).map(group => <li key={group.id}>{group.instrument} · {group.group} · {group.date} · {group.count}{group.sourceCourse ? ` — ${t("cqs.moveFromDraft").replace("{course}", group.sourceCourse)}` : ""}</li>)}</ul>}<TextField label={t("i18nPass.buscar_instrumento_o_grupo_5")} value={pendingSearch} onChange={event => setPendingSearch(event.target.value)} /><Table rows={filteredPending} keyExtractor={group => group.id} pageSize={10} columns={groupColumns} /></Modal>
  {(diagnosticRows.length > 0 || missingRecommendation.length > 0) && <Card><h2 className="mb-3 font-semibold">{t("cqs.resultDiagnostics")}</h2><p className="mb-3 text-sm">{t("cqs.diagnosticHelp")}</p>{missingRecommendation.map(result => <p key={result.definitionId} role="status" className="mb-2 text-sm text-amber-700">{result.instrument}: {t("cqs.noRecommendationQuestion")}</p>)}{diagnosticRows.map(item => <div key={`${item.definitionId}:${item.row.id}`} className="mb-2 rounded border p-3"><p className="font-semibold">{jotformDisplayText(item.row.text)}</p><p className="text-sm">{item.instrument}</p>{item.row.invalid > 0 && <p className="text-sm text-amber-700">{t("cqs.invalidCount").replace("{count}", String(item.row.invalid))}</p>}{item.row.proposal == null && <p className="text-sm text-amber-700">{item.row.reportUse === "recommendation" ? t("cqs.positiveMissing") : t("cqs.scaleMissing")}</p>}{item.row.proposal?.percentage === null && <p className="text-sm text-amber-700">{t("cqs.noValidAnswers")}</p>}{!completed && ["system_admin", "org_admin"].includes(role ?? "") && item.row.externalId && <Button size="sm" variant="secondary" onClick={() => { setCorrection(item); setCorrectionScope("course"); setCorrectionPositive(item.row.effectiveFavorableOptions?.[0] ?? ""); setCorrectionInverse(item.row.effectiveInverse ?? true); setCorrectionMappings({}); setCorrectionError(""); }}>{t("cqs.correctResult")}</Button>}</div>)}</Card>}
  <Modal open={!!correction} title={t("cqs.correctResult")} onClose={() => { if (!correctionBusy) setCorrection(null); }} footer={<><Button variant="secondary" disabled={correctionBusy} onClick={() => setCorrection(null)}>{t("i18nPass.cancelar_3")}</Button><Button loading={correctionBusy} disabled={correctionBusy || !correction?.row.externalId || (correction?.row.reportUse === "recommendation" && !correctionPositive)} onClick={() => void saveCorrection()}>{t("cqs.saveCorrection")}</Button></>}>
    {correction && <div className="space-y-3"><p>{jotformDisplayText(correction.row.text)}</p><label className="block text-sm">{t("cqs.correctionScope")}<select className="mt-1 block w-full rounded border p-2" value={correctionScope} onChange={event => setCorrectionScope(event.target.value as "course" | "instrument")}><option value="course">{t("cqs.onlyCourse")}</option>{role === "system_admin" && <option value="instrument">{t("cqs.entireInstrument")}</option>}</select></label>
    {correction.row.reportUse === "recommendation" ? <label className="block text-sm">{t("cqs.positiveAnswer")}<select className="mt-1 block w-full rounded border p-2" value={correctionPositive} onChange={event => setCorrectionPositive(event.target.value)}><option value="">{t("cqs.chooseOption")}</option>{correction.row.options.map(option => <option key={option.value} value={option.value}>{jotformDisplayText(option.value)}</option>)}</select></label> : <label className="flex items-center gap-2"><input type="checkbox" checked={correctionInverse} onChange={event => setCorrectionInverse(event.target.checked)} />{t("cqs.inverseScale")}</label>}
    {!!correction.row.invalidOptions?.length && <><p className="text-sm">{t("cqs.mapInvalidHelp")}</p>{correction.row.invalidOptions.map(invalid => <label key={invalid.value} className="block text-sm">{jotformDisplayText(invalid.value)} ({invalid.count})<select className="mt-1 block w-full rounded border p-2" value={correctionMappings[invalid.value] ?? ""} onChange={event => setCorrectionMappings(current => ({ ...current, [invalid.value]: event.target.value }))}><option value="">{t("cqs.leaveUnchanged")}</option>{correction.row.options.map(option => <option key={option.value} value={option.value}>{jotformDisplayText(option.value)}</option>)}</select></label>)}</>}
    <p className="text-sm">{t("cqs.correctionNote")}</p>{correctionError && <p role="alert" className="text-danger">{correctionError}</p>}</div>}
  </Modal>
  {!!pending?.linkedGroups.length && <Card><h2 className="mb-2 font-semibold">{t("cqs.linkedGroups")}</h2><Table rows={pending.linkedGroups} keyExtractor={group => group.id} pageSize={10} columns={[{ key: "instrument", header: t("cqs.instrumentLabel") }, { key: "group", header: t("i18nPass.grupo_7") }, { key: "date", header: t("i18nPass.fecha_8") }, { key: "count", header: t("i18nPass.numero_de_respuestas_9") }, { key: "unlink", header: "", render: group => !completed ? <Button size="sm" variant="secondary" onClick={() => { setAttachError(null); setUnlinkId(group.id); }}>{t("cqs.unlink")}</Button> : null }]} /></Card>}
  {!completed && pending?.instruments.filter(instrument => instrument.linked && !pending.linkedGroups.some(group => group.definitionId === instrument.id)).map(instrument => <Card key={instrument.id}><div className="flex items-center justify-between gap-3"><span>{instrument.title} · v{instrument.version}</span><Button size="sm" variant="secondary" onClick={() => { setAttachError(null); setUnlinkInstrument(instrument.id); }}>{t("cqs.unlink")}</Button></div></Card>)}
  <Modal open={!!unlinkId || !!unlinkInstrument} title={t("cqs.unlinkTitle")} onClose={() => { if (!attaching) { setUnlinkId(null); setUnlinkInstrument(null); } }} footer={<><Button variant="secondary" disabled={attaching} onClick={() => { setUnlinkId(null); setUnlinkInstrument(null); }}>{t("i18nPass.cancelar_3")}</Button><Button loading={attaching} disabled={attaching} onClick={() => void unlinkGroup()}>{t("cqs.unlink")}</Button></>}><p>{unlinkInstrument ? t("cqs.unlinkInstrumentConfirmation").replace("{instrument}", pending?.instruments.find(item => item.id === unlinkInstrument)?.title ?? "") : t("cqs.unlinkConfirmation").replace("{group}", pending?.linkedGroups.find(group => group.id === unlinkId)?.group ?? "")}</p>{attachError && <p role="alert" className="text-danger">{attachError}</p>}</Modal>
  {!!courseInstructors.length && <Card><h2 className="mb-3 font-semibold">{t("cqs.courseInstructors")}</h2><div className="flex flex-wrap gap-3">{courseInstructors.map(instructor => <Link key={instructor.id} className="sge-action-link" to={`/instructors?${new URLSearchParams({ instructorId: instructor.id, courseId: courseId ?? "" })}`}>{instructor.name}</Link>)}</div></Card>}
  {!results.length && <Card><p>{t("screens.0")}</p>{courseId && <Link className="sge-action-link" to={`/courses/${encodeURIComponent(courseId)}/complementary`}>{t("screens.1")}</Link>}</Card>}{results.map(result => <ComplementResultsView key={result.definitionId} result={result} />)}<Card><h2 className="font-semibold">{t("i18nPass.actividades_mejor_valoradas_12")}</h2><p className="my-2 text-sm">{t("i18nPass.hasta_cinco_actividades_con_mayor_porcentaje_13")}</p><Table rows={topActivities} keyExtractor={row => row.id} emptyText={t("i18nPass.no_hay_actividades_con_una_escala_reconocida_14")} columns={[{ key: "name", header: t("i18nPass.actividad_15") }, { key: "score", header: t("i18nPass.resultado_favorable_16"), render: row => `${formatDisplayNumber(row.proposal.percentage!)}% (${row.proposal.favorable}/${row.proposal.total})` }]} /></Card><Card><h2 className="font-semibold">{t("i18nPass.impact_quote_17")}</h2><p className="my-2 text-sm">{t("i18nPass.selecciona_una_respuesta_para_el_borrador_del_22")}</p>{quoteMessage && <p role="status">{quoteMessage}</p>}<Table rows={results.flatMap(result => (result.testimonials ?? []).map(item => ({ ...item, definitionId: result.definitionId })))} keyExtractor={item => `${item.definitionId}-${item.submissionId}-${item.questionId}`} pageSize={10} emptyText={t("i18nPass.no_hay_citas_disponibles_configura_las_pregun_23")} columns={[{ key: "text", header: t("i18nPass.respuesta_18"), render: item => <p className="max-w-xl whitespace-pre-wrap">{jotformDisplayText(item.text)}</p> }, { key: "name", header: t("i18nPass.nombre_19"), render: item => item.name ?? "Sin nombre" }, { key: "select", header: "", render: item => <Button size="sm" variant="secondary" disabled={savingQuote || completed} onClick={() => void selectQuote(item)}>{t("i18nPass.usar_en_el_reporte_20")}</Button> }]} /></Card></div>;
}
