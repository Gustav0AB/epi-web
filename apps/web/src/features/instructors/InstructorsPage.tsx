import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { SiteDto } from "@epi/shared";
import { Button, Card, Label, Skeleton, Table, TextField } from "@epi/ui";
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
  return <div className="relative flex flex-col gap-1" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setText(selectedLabel); } }}>
    <label htmlFor={id} className="text-sm font-medium text-gray-700">{label}</label>
    <div className="relative"><input ref={input} id={id} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={`${id}-options`} aria-activedescendant={open && filtered[highlighted] ? `${id}-option-${highlighted}` : undefined} value={text} placeholder={placeholder} autoComplete="off" onFocus={showOptions} onClick={() => { if (!open) showOptions(); }} onChange={event => { setText(event.target.value); setHighlighted(0); setOpen(true); }} onKeyDown={event => { if (event.key === "ArrowDown") { event.preventDefault(); if (!open) showOptions(); else setHighlighted(index => Math.min(index + 1, filtered.length - 1)); } else if (event.key === "ArrowUp") { event.preventDefault(); setHighlighted(index => Math.max(index - 1, 0)); } else if (event.key === "Enter" && open && filtered[highlighted]) { event.preventDefault(); select(filtered[highlighted]); } else if (event.key === "Escape") { setOpen(false); setText(selectedLabel); } }} className="h-9 w-full rounded-md border border-gray-300 bg-white py-2 pl-3 pr-9 text-sm text-gray-900 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" /><button type="button" aria-label={label} tabIndex={-1} onMouseDown={event => event.preventDefault()} onClick={() => { if (open) { setOpen(false); setText(selectedLabel); } else { input.current?.focus(); showOptions(); } }} className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-gray-600"><span aria-hidden="true">▾</span></button></div>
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
  }, []);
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
  if (instructorId || season) {
    const result = results[0];
    const courses = result ? instructorCoursesWithData(result) : [];
    const chosen = result && courses.find(course => course.courseId === selectedCourse);
    const display = result && chosen ? [{ ...result, courses: [chosen] }] : [];
    const range = [from, to].filter(Boolean).join(" – ");
    return <div className="sge-instructors space-y-5"><Link className="inline-flex items-center gap-1 text-primary underline" to={`/instructors${filters ? `?${filters}` : ""}`}>← {t("instructors.back")}</Link>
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
    <Card className="sge-filter-panel"><h2 className="mb-3 font-semibold">{t("interface.extra49")}</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <SearchableFilter placeholder={t("reports.all")} label={t("users.table.name")} value={search} options={[{ value: "", label: t("reports.all") }, ...names.map(value => ({ value, label: value }))]} onChange={setSearch} />
      <SearchableFilter placeholder={t("reports.all")} label={t("reports.site")} value={filterSite} options={[{ value: "", label: t("reports.all") }, ...sites.filter(site => cqsOptions.observations.some(item => item.siteId === site.id)).map(site => ({ value: site.id, label: site.name }))]} onChange={setFilterSite} />
      <SearchableFilter placeholder={t("reports.all")} label={t("interface.extra50")} value={filterCourse} options={[{ value: "", label: t("reports.all") }, ...groups.map(value => ({ value, label: value }))]} onChange={setFilterCourse} />
      <SearchableFilter placeholder={t("reports.all")} label={t("instructors.cqsInstrument")} value={filterInstrument} options={[{ value: "", label: t("reports.all") }, ...cqsOptions.instruments.map(item => ({ value: item.id, label: item.name }))]} onChange={setFilterInstrument} />
      <TextField type="date" label={t("interface.extra63")} value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} /><TextField type="date" label={t("interface.extra64")} value={to} min={from || undefined} onChange={event => setTo(event.target.value)} />
    </div><div className="my-4"><Button disabled={loading || !seasonIds.length || !!(from && to && from > to)} onClick={() => { const next = new URLSearchParams(filters); next.set("view", "season"); navigate(`/instructors?${next}`); }}>{t("instructors.createSeasonReport")}</Button></div>
    {loading ? <Skeleton /> : <Table rows={displayRows} keyExtractor={item => item.key} emptyText={t("interface.extra51")} pageSize={10} columns={[{ key: "name", header: "Instructor" }, { key: "sites", header: t("nav.sites"), render: item => item.sites.join(", ") }, { key: "courses", header: t("nav.courses"), render: item => item.groups.length }, { key: "view", header: "", render: item => item.instructorId ? <Button variant="secondary" size="sm" onClick={() => navigate(`/instructors/${encodeURIComponent(item.instructorId!)}${filters ? `?${filters}` : ""}`)}>{t("interface.extra52")}</Button> : <span className="text-sm text-gray-500">{t(item.courseAssigned ? "instructors.awaitingIdentity" : "instructors.awaitingCourse")}</span> }]} />}</Card>
  </div>;
}
