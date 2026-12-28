import { useI18n as useScreenTranslations } from "../../lib/i18n";
import { useState } from "react";
import { Button, Dropdown, TextField } from "@epi/ui";
import type { CategoryDto } from "@epi/shared";
import { apiClient } from "../../lib/api-client";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";

export function SetupSubcategoryOther({ organizationId, siteId, categories, onCreate, onCancel }: { siteId: string; organizationId: string; categories: CategoryDto[]; onCreate: (category: CategoryDto) => void; onCancel: () => void }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const { t: translateScreen } = useScreenTranslations();
  const [category, setCategory] = useState("");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const names = [...new Set(categories.filter(item => item.isActive && item.organizationId === organizationId).map(item => item.name))].sort();
  async function save() {
    if (!category || !name.trim()) return;
    setSaving(true); setError(null);
    try { const created = await apiClient.post<CategoryDto>("/api/categories", { organizationId, name: category, subcategory: name.trim() }); onCreate(created); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo completar la asignación. Revisa los datos de la categoría."); }
    finally { setSaving(false); }
  }
  return <div className="space-y-2 rounded border p-3">
    <Dropdown label={sgeTranslate("languageAudit.327")} value={category} options={[{ value: "", label: translateScreen("interface.extra42") }, ...names.map(value => ({ value, label: value }))]} onChange={setCategory} />
    <TextField label={sgeTranslate("languageAudit.328")} value={name} maxLength={200} onChange={event => setName(event.target.value)} />
    {error && <p role="alert" className="text-danger">{error}</p>}
    <div className="flex gap-2"><Button size="sm" disabled={!category || !name.trim()} loading={saving} onClick={() => void save()}>{sgeTranslate("languageAudit.329")}</Button><Button size="sm" variant="secondary" disabled={saving} onClick={onCancel}>{translateScreen("unregistered.cancel")}</Button></div>
  </div>;
}
