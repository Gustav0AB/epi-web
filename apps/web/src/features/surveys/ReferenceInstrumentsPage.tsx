import { WorkspaceTabs } from "../../shared/components/TabNavigation";
import { useI18n } from "../../lib/i18n";
import { Skeleton } from "@epi/ui";
import { useEffect, useState } from "react";
import { Button, Card, Label, Table } from "@epi/ui";
import { apiClient } from "../../lib/api-client";

type Reference = { id: string; instrumentName: string | null; jotformFormId: string; version: number; site: { id: string; name: string } };
type Configuration = { questions: { id: string; text: string; type: string; role: string; options: string[]; isFilter: boolean; classification: { category?: string; subcategory?: string | null } | null; analysisScoring: { maxScore?: number | null; correctAnswer?: string | null }[] | null; weight: { factor?: number } | null }[] };

export function ReferenceInstrumentsPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<Reference[]>([]);
  const [selected, setSelected] = useState<Reference | null>(null);
  const [configuration, setConfiguration] = useState<Configuration | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => { let active = true; void apiClient.get<Reference[]>("/api/surveys/reference-instruments").then(value => { if (active) { const latest = new Map<string, Reference>(); for (const item of value) { const key = JSON.stringify([item.site.id, item.jotformFormId]); if (!latest.has(key) || latest.get(key)!.version < item.version) latest.set(key, item); } setItems([...latest.values()]); } }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "No se pudieron cargar los instrumentos"); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []);
  useEffect(() => { let active = true; setConfiguration(null); if (selected) void apiClient.get<Configuration>(`/api/surveys/definitions/${encodeURIComponent(selected.id)}/reuse-configuration`).then(value => { if (active) setConfiguration(value); }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "No se pudo cargar la configuración"); }); return () => { active = false; }; }, [selected]);
  return <div className="space-y-4"><Label variant="title">{t("screens.14")}</Label><p>{t("screens.15")}</p><WorkspaceTabs />{error && <p role="alert" className="text-danger">{error}</p>}<Card><Table rows={items} loading={loading} keyExtractor={row => row.id} emptyText={t("screens.16")} columns={[{ key: "instrument", header: t("screens.17"), render: row => row.instrumentName || row.jotformFormId }, { key: "site", header: t("screens.18"), render: row => row.site.name }, { key: "version", header: t("screens.19") }, { key: "view", header: t("screens.20"), render: row => <Button variant="secondary" size="sm" onClick={() => { setError(null); setSelected(row); }}>{t("screens.21")}</Button> }]} /></Card>{selected && <Card><h2 className="font-semibold">{selected.instrumentName || selected.jotformFormId} · {selected.site.name}</h2>{!configuration ? <Skeleton /> : <Table rows={configuration.questions} keyExtractor={row => row.id} pageSize={10} columns={[{ key: "text", header: t("screens.6") }, { key: "type", header: t("screens.22") }, { key: "role", header: t("screens.23") }, { key: "category", header: t("screens.24"), render: row => [row.classification?.category, row.classification?.subcategory].filter(Boolean).join(" / ") || "—" }, { key: "score", header: t("screens.25"), render: row => row.analysisScoring?.[0]?.maxScore != null ? `Máximo: ${row.analysisScoring[0].maxScore}` : t("screens.26") }, { key: "filter", header: t("screens.27"), render: row => row.isFilter ? t("screens.28") : t("screens.29") }, { key: "options", header: t("screens.30"), render: row => row.options.join(", ") || "—" }]} />}</Card>}</div>;
}
