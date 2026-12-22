/** Use the first course date; never substitute the download or publication date. */
export function courseReportFilename(dates: readonly string[], school: string): string {
  const date = [...dates].filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value)).sort()[0];
  return safeReportFilename([date, school].filter(Boolean).join("_"));
}
export function safeReportFilename(value: string): string {
  return value.trim().replace(/[\s\/\\]+/g, "_").replace(/[^\p{L}\p{N}_-]+/gu, "").replace(/_+/g, "_").replace(/^_+|_+$/g, "").slice(0, 180) || "reporte";
}
