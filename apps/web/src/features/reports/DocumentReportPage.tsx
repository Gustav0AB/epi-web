import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import DownloadIcon from "@mui/icons-material/Download";
import { Button } from "@epi/ui";
import type { ReportData, ReportTemplate } from "./templates/types";
import { ReportRenderer } from "./components/ReportRenderer";
import { downloadVisualCoursePdf } from "./lib/visual-course-pdf";
import { loadReportTranslations } from "./lib/category-translations";
import { ReportPrintHeader } from "./components/ReportPrintHeader";
import { useI18n, type I18nKey } from "../../lib/i18n";

type AppliedFilter = { label: string; value: string };

type DocumentReportPageProps = {
  template: ReportTemplate;
  data: ReportData;
  appliedFilters: AppliedFilter[];
  notice?: string;
  filename?: string;
};

// Vista "documento oficial": mismo ReportRenderer que la vista interactiva,
// en modo "document". La descarga es un PDF real generado con
// @react-pdf/renderer (lib/document-pdf.tsx) — no window.print(): el donante
// se lleva un documento con el formato institucional, no una captura de la
// pantalla.
export function ReportPdfDownload({ template, data, appliedFilters, notice, filename }: DocumentReportPageProps) {
  const { t, lang } = useI18n();
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [capture, setCapture] = useState(false);
  const [moduleLoadError, setModuleLoadError] = useState(false);
  const captureRef = useRef<HTMLDivElement>(null);

  async function handleDownloadPdf() {
    setGenerating(true); setError(null); setModuleLoadError(false);
    try {
      if (template.category === "course-impacts") {
        await loadReportTranslations(data.texts.siteId).catch(() => []);
        flushSync(() => setCapture(true));
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        if (!captureRef.current) throw new Error(t("documentReport.captureError"));
        await downloadVisualCoursePdf(captureRef.current, template.title, filename);
      } else {
        const { downloadDocumentPdf } = await import("./lib/document-pdf").catch(() => { setModuleLoadError(true); throw new Error(t("documentReport.moduleLoadError")); });
        const localized = localizeCoursePdf(template, data, t);
        await downloadDocumentPdf({
          template: localized.template,
          data: localized.data,
          locale: lang === "es" ? "es-MX" : "en-US",
          appliedFilters,
          ...(notice ? { notice } : {}),
          generatedOnLabel: t("documentReport.generatedOn"),
          noDataText: t("reportRenderer.noData"),
        });
      }
    } catch (error) { setError(error instanceof Error ? error.message : t("documentReport.captureError")); } finally {
      setCapture(false); setGenerating(false);
    }
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => void handleDownloadPdf()} disabled={generating}>
        <DownloadIcon style={{ fontSize: 16 }} className="mr-1.5" />
        {generating ? t("documentReport.generatingPdf") : t("documentReport.downloadPdf")}
      </Button>
      {error && <div role="alert" className="flex flex-wrap items-center gap-2"><p className="text-danger">{error}</p>{moduleLoadError && <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>{t("documentReport.reloadPage")}</Button>}</div>}
      {capture && <div aria-hidden="true" className="pointer-events-none fixed left-[-10000px] top-0 w-[794px] bg-white"><div ref={captureRef}><ReportRenderer template={template} data={data} mode="document" /></div></div>}
    </>
  );
}

/** Keep fixed report text consistent between the screen and exported document. */
export function localizeCoursePdf(template: ReportTemplate, data: ReportData, t: (key: I18nKey) => string) {
  if (template.category !== "course-impacts" || data.texts.scientificTopOne === undefined) return { template, data };
  const titles: Record<string, I18nKey> = { "course-activity-satisfaction": "report.impact.activitySatisfaction", "conservation-impacts": "report.impact.conservation", "environmental-literacy": "report.impact.categoryChart", "course-impact-table": "report.impact.epiCourse", "most-improved": "report.impact.mostImproved", "spotlight-chart": "report.impact.scientificChart", "spotlight-text": "report.impact.spotlight" };
  const recommendation = typeof data.kpis.recommendation === "number" ? `${data.kpis.recommendation}% ` : "";
  const top = [data.texts.scientificTopOne, data.texts.scientificTopTwo].filter(Boolean).join(` ${t("report.impact.and")} `);
  const blocks = template.blocks.flatMap(block => {
    if (block.id === "recommendation") return [{ id: block.id, type: "text" as const, content: `${recommendation}${t("report.impact.recommendation")}` }];
    if (block.id === "spotlight-text") return [{ id: block.id, type: "text" as const, title: t("report.impact.spotlight"), content: `${t("report.impact.science")}${top ? ` ${t("report.impact.scienceImproved")} ${top}.` : ""}` }];
    if (block.id === "summary-kpis" && block.type === "kpi-group") return [{ ...block, items: block.items.map(item => ({ ...item, label: item.key === "overallSatisfaction" ? t("report.impact.overallSatisfaction") : item.key === "overallImprovement" ? t("report.impact.overallImprovement") : item.label })) }];
    const translated = titles[block.id] ? { ...block, title: t(titles[block.id]!) } : block;
    return block.id === "course-activity-satisfaction" ? [translated, { id: "activity-explanation", type: "text" as const, content: t("report.impact.activityExplanation") }] : [translated];
  });
  return { template: { ...template, blocks }, data };
}

export function DocumentReportPage(props: DocumentReportPageProps) {
  const { template, data, appliedFilters, notice } = props;
  return (
    <div className={template.category === "course-impacts" ? "mx-auto w-full max-w-[794px]" : "mx-auto max-w-3xl"}>
      <div className="print:hidden mb-4 flex flex-col items-end gap-2">
        <ReportPdfDownload {...props} />
      </div>
      <div id="report-document" className={`bg-white ${template.category === "course-impacts" ? "" : "rounded-lg border border-gray-200 p-10 print:border-0 print:p-0"}`}>
        {template.category !== "course-impacts" && <>{notice && <p className="mb-4 rounded border border-amber-500 p-3 font-semibold">{notice}</p>}<ReportPrintHeader title={template.title} subtitle={template.subtitle} appliedFilters={appliedFilters} /></>}
        <ReportRenderer template={template} data={data} mode="document" />
      </div>
    </div>
  );
}
