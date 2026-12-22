import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { InteractiveCourseReportPage } from "../features/reports/InteractiveCourseReportPage";
import { verticalAxisHeight, wrapAxisLabel } from "../features/reports/components/ChartAxisLabels";

describe("report display", () => {
  it("keeps every word in long graph labels and splits long words", () => {
    expect(wrapAxisLabel("Interactive Educational Lessons", 12)).toEqual(["Interactive", "Educational", "Lessons"]);
    expect(wrapAxisLabel("ExtraordinaryLongWord", 8).join("")).toBe("ExtraordinaryLongWord");
    expect(verticalAxisHeight(["A very long instructor name that requires multiple lines and additional words to test extremely long labels on this chart", "Ana"])).toBeGreaterThan(190);
  });
  it("asks for filters before rendering an empty report", () => {
    const html = renderToStaticMarkup(<MemoryRouter initialEntries={["/interactive-reports"]}><InteractiveCourseReportPage /></MemoryRouter>);
    expect(html).toContain("Selecciona filtros para poder ver información");
    expect(html).not.toContain("Environmental Literacy");
    expect(html).not.toContain('data-report-page="1"');
  });
});
