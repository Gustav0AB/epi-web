import type { CategoryDto } from "@epi/shared";
import { apiClient } from "../../../lib/api-client";
import { useAuthStore } from "../../../store/auth.store";
import { useEffect, useState } from "react";

type Lang = "es" | "en";
const cache = new Map<string, CategoryDto[]>();
const inFlight = new Map<string, Promise<CategoryDto[]>>();
export function clearReportTranslations() { cache.clear(); }
function cacheKey(siteId?: string) { return `${useAuthStore.getState().token ?? ""}:${siteId ?? ""}`; }
export async function loadReportTranslations(siteId?: string) {
 const key = cacheKey(siteId); const known = cache.get(key); if (known) return known;
 const running = inFlight.get(key); if (running) return running;
 const url = `/api/categories${siteId ? `?siteId=${encodeURIComponent(siteId)}` : ""}`;
 const task = apiClient.get<CategoryDto[]>(url).then(rows => { cache.set(key, rows); return rows; }).finally(() => inFlight.delete(key));
 inFlight.set(key, task); return task;
}
export function useReportTranslations(siteId?: string) {
 const [rows, setRows] = useState<CategoryDto[]>(() => cache.get(cacheKey(siteId)) ?? []);
 useEffect(() => { let active = true; setRows(cache.get(cacheKey(siteId)) ?? []); void loadReportTranslations(siteId).then(value => { if (active) setRows(value); }).catch(() => {}); return () => { active = false; }; }, [siteId]);
 return rows;
}
// Only resolve unambiguous translations; similarly named categories in different organizations must not be mixed.
export function reportCategoryLabel(rows: CategoryDto[], value: string, lang: Lang, category?: string) {
 const clean = (text: string) => text.trim().normalize("NFKC").toLocaleLowerCase();
 const matching = rows.filter(row => category ? clean(row.name) === clean(category) && row.subcategory && clean(row.subcategory) === clean(value) : clean(row.name) === clean(value));
 const translations = [...new Set(matching.map(row => category ? (lang === "es" ? row.subcategoryEs : row.subcategoryEn) : (lang === "es" ? row.nameEs : row.nameEn)).filter((item): item is string => !!item?.trim()).map(item => item.trim()))];
 return translations.length === 1 ? translations[0]! : value;
}
export function reportSubcategoryLabel(rows: CategoryDto[], value: string, lang: Lang, category?: string) {
 if (category) return reportCategoryLabel(rows, value, lang, category);
 const matches = rows.filter(row => row.subcategory?.trim().toLocaleLowerCase() === value.trim().toLocaleLowerCase());
 const values = [...new Set(matches.map(row => lang === "es" ? row.subcategoryEs : row.subcategoryEn).filter((item): item is string => !!item?.trim()).map(item => item.trim()))];
 return values.length === 1 ? values[0]! : value;
}
