import { useState, useEffect } from "react";
import { Pagination } from "./Pagination.js";
import { useI18n } from "./i18n.js";

export type Column<T> = {
  key: string;
  header: string;
  render?: (row: T, index: number) => React.ReactNode;
  align?: "left" | "center" | "right";
};

type TableProps<T> = {
  columns: Column<T>[];
  rows: T[];
  keyExtractor: (row: T, index: number) => string;
  loading?: boolean;
  emptyText?: string;
  pageSize?: number;
};

const alignClass = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
} as const;

export function Table<T extends Record<string, unknown>>({
  columns,
  rows,
  keyExtractor,
  loading = false,
  emptyText,
  pageSize: initialPageSize,
}: TableProps<T>) {
  const { t } = useI18n();
  const paginated = initialPageSize !== undefined;
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(initialPageSize ?? 25);

  useEffect(() => { setPage(0); }, [size]);
  useEffect(() => { setPage(current => Math.min(current, Math.max(0, Math.ceil(rows.length / size) - 1))); }, [rows.length, size]);

  const totalPages = Math.ceil(rows.length / size);
  const displayRows = paginated ? rows.slice(page * size, (page + 1) * size) : rows;

  return (
    <div className="min-w-0 space-y-2">
      <div className="w-full max-w-full overflow-x-auto rounded-xl border border-[#e0dfd7]">
        {!loading && rows.length === 0 && (
          <div className="p-5 text-center text-sm text-gray-600 md:hidden" role="status">
            {emptyText ?? t("table.noData")}
          </div>
        )}
        <table role="table" className={["epi-responsive-table min-w-full divide-y divide-gray-200 bg-white text-sm", !loading && rows.length === 0 ? "hidden md:table" : ""].join(" ")} aria-busy={loading} aria-label={loading ? t("table.loading") : undefined}>
          <thead className="bg-[#eef3f3]">
            <tr>
              {columns.map((col) => (
                <th
                  scope="col"
                  key={col.key}
                  className={[
                    "px-4 py-3.5 font-semibold text-[#405761]",
                    alignClass[col.align ?? "left"],
                  ].join(" ")}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              Array.from({ length: 4 }, (_, row) => <tr key={row} aria-hidden="true">{columns.map(col => <td key={col.key} className="px-4 py-3"><div className="h-4 w-4/5 animate-pulse rounded bg-gray-200 motion-reduce:animate-none" /></td>)}</tr>)
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-8 text-center text-gray-400">
                  {emptyText ?? t("table.noData")}
                </td>
              </tr>
            ) : (
              displayRows.map((row, index) => (
                <tr key={keyExtractor(row, index)} className="transition-colors hover:bg-gray-50">
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={["px-4 py-3.5 text-gray-700", alignClass[col.align ?? "left"]].join(" ")}
                    >
                      {col.header && <span className="epi-table-label" aria-hidden="true">{col.header}</span>}
                      <div className="epi-table-value">{col.render ? col.render(row, index) : String(row[col.key] ?? "")}</div>
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {paginated && !loading && rows.length > 0 && <Pagination meta={{ page: page + 1, pageSize: size, total: rows.length, totalPages }} onPageChange={next => setPage(next - 1)} onPageSizeChange={setSize} />}
    </div>
  );
}
