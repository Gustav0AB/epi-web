import { useAuthStore } from "../../store/auth.store";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { SiteDto } from "@epi/shared";
import { Button, Card, DatePicker, Label, Modal, Skeleton, Table } from "@epi/ui";
import { apiClient } from "../../lib/api-client";
import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { surveyApi } from "../surveys/api";
import { InstructorReport } from "./InstructorReport";
import { instructorCoursesWithData, type InstructorResults } from "./instructor-report";

type CqsOptions = { instruments: { id: string; name: string }[]; observations: { name: string; group: string; siteId: string; formId: string; date: string | null; courseId: string | null; instructorId: string | null }[] };
type Instructor = { id: string; name: string; isActive: boolean; organizationId: string; sites: { id: string; name: string }[]; courses: { id: string; name: string; school: string; siteId: string }[] };
function SearchableFilter({ label, value, options, onChange, placeholder }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; placeholder: string }) {
  const { t } = useScreenTranslations();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const selectedLabel = options.find(option => option.value === value)?.label ?? "";
  const [text, setText] = useState(selectedLabel);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  useEffect(() => { setText(selectedLabel); }, [selectedLabel]);
  const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();
  const query = normalize(text.trim());
  const filtered = options.filter(option => !query || normalize(option.label).includes(query));
  function select(option: { value: string; label: string }) { onChange(option.value); setText(option.label); setOpen(false); }
  function showOptions() { setText(""); setHighlighted(0); setOpen(true); }
  return <div className="epi-field relative flex min-w-0 flex-col gap-1.5" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setText(selectedLabel); } }}>
    <label htmlFor={id} className="text-sm font-medium text-gray-700">{label}</label>
    <div className="relative"><input ref={input} id={id} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={`${id}-options`} aria-activedescendant={open && filtered[highlighted] ? `${id}-option-${highlighted}` : undefined} value={text} placeholder={placeholder} autoComplete="off" onFocus={showOptions} onClick={() => { if (!open) showOptions(); }} onChange={event => { setText(event.target.value); setHighlighted(0); setOpen(true); }} onKeyDown={event => { if (event.key === "ArrowDown") { event.preventDefault(); if (!open) showOptions(); else setHighlighted(index => Math.min(index + 1, filtered.length - 1)); } else if (event.key === "ArrowUp") { event.preventDefault(); setHighlighted(index => Math.max(index - 1, 0)); } else if (event.key === "Enter" && open && filtered[highlighted]) { event.preventDefault(); select(filtered[highlighted]); } else if (event.key === "Escape") { setOpen(false); setText(selectedLabel); } }} className="min-h-11 w-full rounded-md border border-gray-300 bg-white py-2.5 pl-3.5 pr-10 text-base text-gray-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary" /><button type="button" aria-label={label} tabIndex={-1} onMouseDown={event => event.preventDefault()} onClick={() => { if (open) { setOpen(false); setText(selectedLabel); } else { input.current?.focus(); showOptions(); } }} className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-gray-600"><span aria-hidden="true">▾</span></button></div>
    {open && <ul id={`${id}-options`} role="listbox" aria-label={label} className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-auto rounded-md border border-gray-300 bg-white py-1 text-sm shadow-lg">{filtered.length ? filtered.map((option, index) => <li key={option.value} id={`${id}-option-${index}`} role="option" aria-selected={option.value === value} onMouseDown={event => event.preventDefault()} onMouseEnter={() => setHighlighted(index)} onClick={() => select(option)} className={`cursor-pointer px-3 py-2 ${index === highlighted ? "bg-sky-50 text-primary" : "text-gray-900"}`}>{option.label}</li>) : <li className="px-3 py-2 text-gray-500">{t("instructors.noMatches")}</li>}</ul>}
  </div>;
}
export function InstructorsPage() {
  const { t } = useScreenTranslations();
  const { instructorId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const requestedCourse = params.get("courseId") ?? "";
  const season = params.get("view") === "season" && !instructorId;
  const role = useAuthStore(state => state.currentUser?.role);
  const [reload, setReload] = useState(0);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSearch, setMergeSearch] = useState("");
  const [mergeIds, setMergeIds] = useState<string[]>([]);
  const [mergeTarget, setMergeTarget] = useState("");
  const [mergeConfirm, setMergeConfirm] = useState(false);
  const [mergeBusy, setMergeBusy] = useState(false);
  const [mergeError, setMergeError] = useState("");
  const [mergeNotice, setMergeNotice] = useState("");
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [cqsOptions, setCqsOptions] = useState<CqsOptions>({ instruments: [], observations: [] });
  const [loading, setLoading] = useState(true);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<InstructorResults[]>([]);
  const [selectedCourse, setSelectedCourse] = useState("");
  const [filterSite, setFilterSite] = useState(params.get("siteId") ?? "");
  const [filterCourse, setFilterCourse] = useState(params.get("group") ?? "");
  const [filterInstrument, setFilterInstrument] = useState(params.get("formId") ?? "");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState(params.get("from") ?? "");
  const [to, setTo] = useState(params.get("to") ?? "");
  const normalizeName = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("und");
  const observations = cqsOptions.observations.filter(item => (!filterSite || item.siteId === filterSite) && (!filterInstrument || item.formId === filterInstrument) && (!filterCourse || item.group === filterCourse) && (!from || !!item.date && item.date >= from) && (!to || !!item.date && item.date <= to));
  const names = [...new Set(cqsOptions.observations.map(item => item.name))].sort((a, b) => a.localeCompare(b));
  const groups = [...new Set(cqsOptions.observations.filter(item => (!filterSite || item.siteId === filterSite) && (!filterInstrument || item.formId === filterInstrument)).map(item => item.group).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const rows = new Map<string, { key: string; name: string; instructorId: string | null; sites: string[]; groups: string[]; courseAssigned: boolean }>();
  for (const observation of observations) {
    if (search && observation.name !== search) continue;
    const instructor = instructors.find(item => item.id === observation.instructorId && item.sites.some(site => site.id === observation.siteId));
    const key = instructor?.id ?? `${observation.siteId}:${normalizeName(observation.name)}`;
    const row = rows.get(key) ?? { key, name: instructor?.name ?? observation.name, instructorId: instructor?.id ?? null, sites: [], groups: [], courseAssigned: !!observation.courseId };
    row.courseAssigned ||= !!observation.courseId;
    const site = sites.find(item => item.id === observation.siteId)?.name;
    if (site && !row.sites.includes(site)) row.sites.push(site);
    if (observation.group && !row.groups.includes(observation.group)) row.groups.push(observation.group);
    rows.set(key, row);
  }
  const displayRows = [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
  const selected = instructors.find(item => item.id === instructorId);
  const query = new URLSearchParams({ ...(filterSite ? { siteId: filterSite } : {}), ...(filterInstrument ? { formId: filterInstrument } : {}), ...(filterCourse ? { group: filterCourse } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) });
  const filters = query.toString();
  const unresolved = observations.filter(item => !item.instructorId || !item.courseId).length;
  useEffect(() => {
    const legacy = params.get("instructorId");
    if (legacy && !instructorId) { const next = new URLSearchParams(params); next.delete("instructorId"); navigate(`/instructors/${encodeURIComponent(legacy)}?${next}`, { replace: true }); }
  }, [instructorId, navigate, params]);
  useEffect(() => {
    let active = true; setLoading(true); setError(null);
    void Promise.all([apiClient.get<Instructor[]>("/api/instructors"), surveyApi.sites(), apiClient.get<CqsOptions>("/api/instructors/cqs-options")]).then(async ([people, siteRows, options]) => {
      const courseIds = [...new Set(options.observations.flatMap(item => item.courseId && !item.instructorId ? [item.courseId] : []))];
      for (const courseId of courseIds) { if (!active) return; await surveyApi.syncCourseCqsInstructors(courseId); }
      if (courseIds.length) [people, options] = await Promise.all([apiClient.get<Instructor[]>("/api/instructors"), apiClient.get<CqsOptions>("/api/instructors/cqs-options")]);
      if (active) { setInstructors(people); setSites(siteRows); setCqsOptions(options); }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : t("instructors.loadError")); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload]);
  const seasonIds = [...new Set(observations.flatMap(item => item.instructorId && item.courseId ? [item.instructorId] : []))].sort();
  const idsKey = seasonIds.join(",");
  useEffect(() => {
    if (loading || (!instructorId && !season)) { setResults([]); return; }
    let active = true; setResultsLoading(true); setError(null); setResults([]); setSelectedCourse(requestedCourse);
    const ids = instructorId ? [instructorId] : seasonIds;
    void (async () => {
      const found: InstructorResults[] = [];
      for (let i = 0; i < ids.length; i += 5) {
        const batch = await Promise.all(ids.slice(i, i + 5).map(id => apiClient.get<InstructorResults>(`/api/instructors/${encodeURIComponent(id)}/cqs-results?${filters}`)));
        if (!active) return;
        found.push(...batch);
      }
      if (active) setResults(found.sort((a, b) => a.instructor.name.localeCompare(b.instructor.name)));
    })().catch(reason => { if (active) setError(reason instanceof Error ? reason.message : t("instructors.reportError")); }).finally(() => { if (active) setResultsLoading(false); });
    return () => { active = false; };
  }, [instructorId, season, loading, idsKey, filters, requestedCourse]);
  type MergeChoice = { key: string; name: string; siteId?: string; instructorId?: string; sites: { id: string; name: string }[] };
  const candidates: MergeChoice[] = instructors.filter(person => person.isActive).map(person => ({ key: `id:${person.id}`, instructorId: person.id, name: person.name, sites: person.sites }));
  const rawSeen = new Set<string>();
  for (const item of cqsOptions.observations) {
    if (item.courseId || item.instructorId) continue;
    const key = `raw:${JSON.stringify([item.siteId, normalizeName(item.name)])}`;
    if (rawSeen.has(key)) continue;
    rawSeen.add(key);
    candidates.push({ key, name: item.name, siteId: item.siteId, sites: [{ id: item.siteId, name: sites.find(site => site.id === item.siteId)?.name ?? item.siteId }] });
  }
  candidates.sort((a, b) => a.name.localeCompare(b.name));
  const mergeChoices = candidates.filter(person => normalizeName(person.name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(normalizeName(mergeSearch).normalize("NFD").replace(/[\u0300-\u036f]/g, "")));
  const mergeSelected = candidates.filter(person => mergeIds.includes(person.key));
  async function mergeInstructors() {
    const target = mergeSelected.find(person => person.key === mergeTarget);
    if (!target || mergeSelected.length < 2) return;
    const sources = mergeSelected.filter(person => person.key !== mergeTarget);
    setMergeBusy(true); setMergeError("");
    try { const result = await apiClient.post<{ name: string; merged: number }>("/api/instructors/merge", { ...(target.instructorId ? { targetId: target.instructorId } : { targetName: { name: target.name, siteId: target.siteId } }), sourceIds: sources.flatMap(person => person.instructorId ? [person.instructorId] : []), sourceNames: sources.flatMap(person => person.siteId ? [{ name: person.name, siteId: person.siteId }] : []) });
      setMergeOpen(false); setMergeConfirm(false); setMergeIds([]); setMergeTarget(""); setSearch(""); setMergeNotice(t("instructors.mergeSuccess").replace("{name}", result.name).replace("{count}", String(result.merged))); setReload(value => value + 1);
    } catch (reason) { setMergeError(reason instanceof Error ? reason.message : t("instructors.mergeError")); }
    finally { setMergeBusy(false); }
  }
  if (instructorId || season) {
    const result = results[0];
    const courses = result ? instructorCoursesWithData(result) : [];
    const chosen = result && courses.find(course => course.courseId === selectedCourse);
    const display = result && chosen ? [{ ...result, courses: [chosen] }] : [];
    const range = [from, to].filter(Boolean).join(" – ");
    return <div className="sge-instructors space-y-5"><Link className="sge-action-link" to={`/instructors${filters ? `?${filters}` : ""}`}>← {t("instructors.back")}</Link>
      <Label variant="title">{season ? t("instructors.seasonReport") : selected?.name ?? result?.instructor.name ?? t("nav.instructors")}</Label>
      {error && <p role="alert" className="text-danger">{error}</p>}
      {(loading || resultsLoading) && <Skeleton />}
      {!loading && !resultsLoading && !error && (season ? <>
        {unresolved > 0 && <p className="rounded bg-amber-50 p-3 text-sm">{t("instructors.unresolvedNotice")}</p>}
        <InstructorReport results={results} title={t("instructors.seasonReport")} {...(range ? { subtitle: range } : {})} filename={["reporte_instructores", from, to].filter(Boolean).join("_")} />
      </> : <><Card><h2 className="mb-3 font-semibold">{t("instructors.coursesWithData")}</h2><Table rows={courses} keyExtractor={course => course.courseId} emptyText={t("instructors.noResults")} pageSize={10} columns={[
        { key: "courseName", header: t("courses.screen34") }, { key: "school", header: t("interface.extra54") },
        { key: "responses", header: t("instructors.responses") }, { key: "view", header: "", render: course => <Button variant="secondary" size="sm" onClick={() => setSelectedCourse(course.courseId)}>{t("instructors.viewResults")}</Button> },
      ]} /></Card>
      {chosen && <InstructorReport results={display} title={t("instructors.individualReport")} subtitle={`${chosen.courseName} · ${chosen.school}`} filename={`${result!.instructor.name}_${chosen.school}`} />}</>)}
    </div>;
  }
  return <div className="sge-instructors space-y-4"><Label variant="title">{t("nav.instructors")}</Label><p className="text-sm">{t("interface.extra45")}</p>{error && <p role="alert" className="text-danger">{error}</p>}
    {mergeNotice && <p role="status">{mergeNotice}</p>}
    <Modal open={mergeOpen} title={t("instructors.mergeButton")} onClose={() => { if (!mergeBusy) setMergeOpen(false); }} footer={<><Button variant="secondary" disabled={mergeBusy} onClick={() => { if (mergeConfirm) setMergeConfirm(false); else setMergeOpen(false); }}>{mergeConfirm ? t("instructors.mergeBack") : t("common.cancel")}</Button><Button loading={mergeBusy} disabled={mergeBusy || mergeIds.length < 2 || !mergeTarget} onClick={() => { if (mergeConfirm) void mergeInstructors(); else setMergeConfirm(true); }}>{mergeConfirm ? t("instructors.mergeConfirm") : t("instructors.mergeReview")}</Button></>}>
      {mergeConfirm ? <div className="space-y-3"><p>{t("instructors.mergeConfirmText").replace("{name}", mergeSelected.find(person => person.key === mergeTarget)?.name ?? "")}</p><ul className="list-disc pl-5">{mergeSelected.map(person => <li key={person.key}>{person.name}{person.key === mergeTarget ? ` · ${t("instructors.mergePrimary")}` : ""}</li>)}</ul><p className="text-sm">{t("instructors.mergePreserves")}</p></div> : <div className="space-y-3"><p>{t("instructors.mergeHelp")}</p><label className="block text-sm">{t("instructors.mergeSearch")}<input className="mt-1 block w-full rounded border border-gray-300 p-2" value={mergeSearch} onChange={event => setMergeSearch(event.target.value)} /></label><div className="max-h-56 space-y-1 overflow-y-auto rounded border p-2">{mergeChoices.map(person => <label className="flex items-center gap-2" key={person.key}><input type="checkbox" checked={mergeIds.includes(person.key)} onChange={event => { const checked = event.target.checked; setMergeIds(current => checked ? [...current, person.key] : current.filter(id => id !== person.key)); if (!checked && mergeTarget === person.key) setMergeTarget(""); }} />{person.name} · {person.sites.map(site => site.name).join(", ")}</label>)}{!mergeChoices.length && <p>{t("instructors.noMatches")}</p>}</div><p className="text-sm">{t("instructors.mergeSelected").replace("{count}",String(mergeIds.length))}: {mergeSelected.map(person => person.name).join(", ")}</p><label className="block text-sm">{t("instructors.mergePrimary")}<select className="mt-1 block w-full rounded border p-2" value={mergeTarget} onChange={event=>setMergeTarget(event.target.value)}><option value="">{t("instructors.mergeChoose")}</option>{mergeSelected.map(person=><option value={person.key} key={person.key}>{person.name}</option>)}</select></label><p className="text-sm">{t("instructors.mergeSameOrg")}</p></div>}{mergeError && <p role="alert" className="mt-3 text-danger">{mergeError}</p>}
    </Modal>
    <Card className="sge-filter-panel"><h2 className="mb-3 font-semibold">{t("interface.extra49")}</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <SearchableFilter placeholder={t("reports.all")} label={t("users.table.name")} value={search} options={[{ value: "", label: t("reports.all") }, ...names.map(value => ({ value, label: value }))]} onChange={setSearch} />
      <SearchableFilter placeholder={t("reports.all")} label={t("reports.site")} value={filterSite} options={[{ value: "", label: t("reports.all") }, ...sites.filter(site => cqsOptions.observations.some(item => item.siteId === site.id)).map(site => ({ value: site.id, label: site.name }))]} onChange={setFilterSite} />
      <SearchableFilter placeholder={t("reports.all")} label={t("interface.extra50")} value={filterCourse} options={[{ value: "", label: t("reports.all") }, ...groups.map(value => ({ value, label: value }))]} onChange={setFilterCourse} />
      <SearchableFilter placeholder={t("reports.all")} label={t("instructors.cqsInstrument")} value={filterInstrument} options={[{ value: "", label: t("reports.all") }, ...cqsOptions.instruments.map(item => ({ value: item.id, label: item.name }))]} onChange={setFilterInstrument} />
      <DatePicker label={t("interface.extra63")} value={from} max={to} onChange={setFrom} /><DatePicker label={t("interface.extra64")} value={to} min={from} onChange={setTo} />
    </div><div className="my-4 flex flex-wrap gap-2"><Button disabled={loading || !seasonIds.length || !!(from && to && from > to)} onClick={() => { const next = new URLSearchParams(filters); next.set("view", "season"); navigate(`/instructors?${next}`); }}>{t("instructors.createSeasonReport")}</Button>
    {["system_admin", "org_admin"].includes(role ?? "") && <Button variant="secondary" onClick={() => { setMergeSearch(""); setMergeIds([]); setMergeTarget(""); setMergeConfirm(false); setMergeError(""); setMergeNotice(""); setMergeOpen(true); }}>{t("instructors.mergeButton")}</Button>}
    </div>
    {loading ? <Skeleton /> : <Table rows={displayRows} keyExtractor={item => item.key} emptyText={t("interface.extra51")} pageSize={10} columns={[{ key: "name", header: "Instructor" }, { key: "sites", header: t("nav.sites"), render: item => item.sites.join(", ") }, { key: "courses", header: t("nav.courses"), render: item => item.groups.length }, { key: "view", header: "", render: item => item.instructorId && item.courseAssigned ? <Button variant="secondary" size="sm" onClick={() => navigate(`/instructors/${encodeURIComponent(item.instructorId!)}${filters ? `?${filters}` : ""}`)}>{t("interface.extra52")}</Button> : <span className="text-sm text-gray-500">{t(item.courseAssigned ? "instructors.awaitingIdentity" : "instructors.awaitingCourse")}</span> }]} />}</Card>
  </div>;
}
