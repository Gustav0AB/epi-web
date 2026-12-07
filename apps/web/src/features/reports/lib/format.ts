import { formatDisplayNumber, roundUpTwo } from "../../../shared/format-number";
import type { FormatKind } from "../templates/types";

export function formatValue(value: number | string, format?: FormatKind, locale = "es-MX"): string {
  if (typeof value === "string") return value;
  switch (format) {
    case "percent":
      return `${formatDisplayNumber(value, locale)}%`;
    case "currency":
      // La moneda (MXN) es una decisión de negocio de EPI, independiente del idioma de la UI.
      return roundUpTwo(value).toLocaleString(locale, { style: "currency", currency: "MXN", minimumFractionDigits: 0, maximumFractionDigits: 2 });
    case "number":
    default:
      return formatDisplayNumber(value, locale);
  }
}
