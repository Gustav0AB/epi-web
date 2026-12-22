import { Document, Image, Page, pdf } from "@react-pdf/renderer";
import { toPng } from "html-to-image";
import { downloadBlob } from "../reports/lib/chart-export";
import { safeReportFilename } from "../reports/lib/report-filename";

export async function downloadInstructorReportPdf(root: HTMLElement, title: string, filename: string) {
  const sections = [...root.querySelectorAll<HTMLElement>("[data-instructor-report-page]")];
  if (!sections.length) throw new Error("No report pages are available.");
  if (document.fonts) await document.fonts.ready;
  await Promise.all([...root.querySelectorAll("img")].map(async image => {
    if (!image.complete) await new Promise<void>((resolve, reject) => { image.addEventListener("load", () => resolve(), { once: true }); image.addEventListener("error", () => reject(new Error("The report image could not be loaded.")), { once: true }); });
    if (!image.naturalWidth) throw new Error("The report image could not be loaded.");
    if (image.decode) await image.decode();
  }));
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  const pages = [];
  for (const section of sections) {
    const { width, height } = section.getBoundingClientRect();
    if (!width || !height) throw new Error("The report has no visible dimensions.");
    const computed = getComputedStyle(section);
    for (let i = 0; i < computed.length; i++) { const key = computed.item(i); if (key.startsWith("--")) section.style.setProperty(key, computed.getPropertyValue(key)); }
    const image = await toPng(section, { backgroundColor: "#fff", pixelRatio: 2, skipFonts: true });
    pages.push({ image, width, height });
  }
  const width = 595.28, minHeight = 841.89;
  const blob = await pdf(<Document title={title}>{pages.map((page, index) => { const height = page.height * width / page.width; return <Page key={index} size={[width, Math.max(minHeight, height)]} wrap={false} style={{ padding: 0, backgroundColor: "#fff" }}><Image src={page.image} style={{ width, height }} /></Page>; })}</Document>).toBlob();
  downloadBlob(blob, `${safeReportFilename(filename)}.pdf`);
}
