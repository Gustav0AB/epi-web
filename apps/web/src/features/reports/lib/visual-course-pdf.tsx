import { Document, Image, Page, pdf } from "@react-pdf/renderer";
import { toPng } from "html-to-image";
import { downloadBlob } from "./chart-export";

type CapturedPage = { image: string; width: number; height: number };
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

/** Capture the same report sections rendered by the preview; do not rebuild its charts. */
export async function captureCourseReportPages(root: HTMLElement): Promise<CapturedPage[]> {
  const sections = Array.from(root.querySelectorAll<HTMLElement>("[data-report-page]"));
  if (sections.length !== 2) throw new Error("No se pudieron preparar las páginas del reporte.");
  if (document.fonts) await document.fonts.ready;
  await Promise.all(Array.from(root.querySelectorAll("img")).map(async image => {
    if (!image.complete) await new Promise<void>((resolve, reject) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => reject(new Error("No se pudo cargar una imagen del reporte.")), { once: true });
    });
    if (!image.naturalWidth) throw new Error("No se pudo cargar una imagen del reporte.");
    if (image.decode) await image.decode();
  }));
  // Responsive charts need layout and ResizeObserver callbacks before capture.
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  const pages: CapturedPage[] = [];
  for (const section of sections) {
    const { width, height } = section.getBoundingClientRect();
    if (!width || !height) throw new Error("El reporte no tiene dimensiones para descargar.");
    // The captured subtree is detached from the theme provider inside the SVG.
    // Copy inherited custom properties so brand colors and fonts remain identical.
    const computed = getComputedStyle(section);
    for (let index = 0; index < computed.length; index++) {
      const property = computed.item(index);
      if (property.startsWith("--")) section.style.setProperty(property, computed.getPropertyValue(property));
    }
    const image = await toPng(section, { backgroundColor: "#ffffff", pixelRatio: 2, skipFonts: true });
    pages.push({ image, width, height });
  }
  return pages;
}

export async function downloadVisualCoursePdf(root: HTMLElement, title: string): Promise<void> {
  const pages = await captureCourseReportPages(root);
  const blob = await pdf(<Document title={title}>{pages.map((page, index) => {
    const scale = Math.min(A4_WIDTH / page.width, A4_HEIGHT / page.height);
    return <Page key={index} size="A4" style={{ padding: 0, backgroundColor: "#ffffff", alignItems: "center" }}><Image src={page.image} style={{ width: page.width * scale, height: page.height * scale }} /></Page>;
  })}</Document>).toBlob();
  const slug = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "reporte";
  downloadBlob(blob, `${slug}.pdf`);
}
