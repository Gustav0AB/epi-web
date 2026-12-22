import { describe, expect, it } from "vitest";
import { courseReportFilename, safeReportFilename } from "../features/reports/lib/report-filename";
describe("report download filename", () => {
  it("uses the earliest course date and school with underscores", () => {
    expect(courseReportFilename(["2026-11-23", "2026-11-22"], "Hawaii Preparatory Academy")).toBe("2026-11-22_Hawaii_Preparatory_Academy");
  });
  it("cleans unsafe characters without inventing a missing date", () => {
    expect(courseReportFilename([], "Niños / Escuela" )).toBe("Niños_Escuela");
    expect(safeReportFilename("2026 Reporte de temporada")).toBe("2026_Reporte_de_temporada");
  });
});
