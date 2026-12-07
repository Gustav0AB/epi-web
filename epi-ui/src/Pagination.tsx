import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
type PaginationMeta = { total: number; page: number; pageSize: number; totalPages: number };
import { Button } from "./Button.js";
import { useI18n } from "./i18n.js";

type Props = { meta: PaginationMeta; onPageChange: (page: number) => void; disabled?: boolean; onPageSizeChange?: (size: number) => void };

export function Pagination({ meta, onPageChange, disabled, onPageSizeChange }: Props) {
  const { t } = useI18n();
  const count = Math.max(1, meta.totalPages);
  const pages = Array.from(new Set([1, count, ...Array.from({ length: 5 }, (_, i) => meta.page - 2 + i)].filter(page => page >= 1 && page <= count))).sort((a, b) => a - b);
  const from = meta.total === 0 ? 0 : (meta.page - 1) * meta.pageSize + 1;
  return (
    <nav className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-gray-600" aria-label={t("pagination.label")}>
      {onPageSizeChange && <label className="flex items-center gap-2">{t("table.rowsPerPage")}<select value={meta.pageSize} onChange={event => onPageSizeChange(Number(event.target.value))} className="rounded border border-gray-200 bg-white px-2 py-1">{[10, 25, 50, 100].map(size => <option key={size} value={size}>{size}</option>)}</select></label>}
      <span aria-live="polite">{from}–{Math.min(meta.page * meta.pageSize, meta.total)} {t("table.of")} {meta.total}</span>
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="secondary" size="sm" aria-label={t("table.prevPage")} title={t("table.prevPage")} disabled={disabled || meta.page <= 1} onClick={() => onPageChange(meta.page - 1)}><ChevronLeftIcon aria-hidden="true" fontSize="small" /></Button>
        {pages.map((page, index) => <span key={page} className="flex items-center gap-1">{index > 0 && page - pages[index - 1]! > 1 && <span aria-hidden="true">…</span>}<button type="button" aria-label={`Página ${page}`} aria-current={page === meta.page ? "page" : undefined} disabled={disabled || page === meta.page} className={`min-w-8 rounded px-2 py-1 ${page === meta.page ? "bg-primary-hover text-white" : "hover:bg-gray-100"}`} onClick={() => onPageChange(page)}>{page}</button></span>)}
        <Button variant="secondary" size="sm" aria-label={t("table.nextPage")} title={t("table.nextPage")} disabled={disabled || meta.page >= meta.totalPages} onClick={() => onPageChange(meta.page + 1)}><ChevronRightIcon aria-hidden="true" fontSize="small" /></Button>
      </div>
    </nav>
  );
}
