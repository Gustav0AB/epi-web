export function roundUpTwo(value: number): number {
  if (!Number.isFinite(value)) return value;
  const rounded = Math.ceil((value - Number.EPSILON * Math.max(1, Math.abs(value)) * 4) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}
export function formatDisplayNumber(value: number, locale = "en-US"): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(roundUpTwo(value));
}
