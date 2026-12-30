import { jotformDisplayText } from "../../surveys/jotform-display";
import { formatDisplayNumber } from "../../../shared/format-number";
import { brandColors } from "../../../config/theme";
import { useEffect, useRef, useState, type RefObject } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ChartBlock } from "../templates/types";
import { exportChartAsPng, exportChartAsSvg } from "../lib/chart-export";
import { useI18n } from "../../../lib/i18n";
import { WrappedHorizontalTick, wrapAxisLabel } from "./ChartAxisLabels";

const PIE_COLORS = [brandColors.blue, brandColors.orange, brandColors.darkTurquoise, brandColors.red, brandColors.purple, brandColors.gold];
const INK = brandColors.gray;

type ChartBlockViewProps = {
  block: ChartBlock;
  data: Record<string, unknown>[];
  showExport?: boolean;
  barColors?: readonly string[];
};

export function ChartExportButtons({ containerRef, filename }: { containerRef: RefObject<HTMLDivElement | null>; filename: string }) {
  const { t } = useI18n();
  return (
    <div className="print:hidden flex gap-1">
      <button
        onClick={() => containerRef.current && exportChartAsPng(containerRef.current, filename)}
        title={t("chart.downloadPng")}
        className="rounded p-1 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-700"
      >PNG</button>
      <button
        onClick={() => containerRef.current && exportChartAsSvg(containerRef.current, filename)}
        title={t("chart.downloadSvg")}
        className="rounded p-1 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-700"
      >SVG</button>
    </div>
  );
}

export function ChartBlockView({ block, data, showExport = true, barColors, headingClassName = "text-sm" }: ChartBlockViewProps & { headingClassName?: string }) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const filename = block.id;
  const [chartWidth, setChartWidth] = useState(0);
  const labelWidth = Math.max(4, Math.min(12, Math.floor(((chartWidth || 320) - 80) / Math.max(data.length, 1) / 5.8)));
  const displayData = data.map(row => ({ ...row, [block.xKey]: typeof row[block.xKey] === "string" ? jotformDisplayText(row[block.xKey] as string) : row[block.xKey] }));
  const labelHeight = Math.max(28, ...displayData.map(row => wrapAxisLabel(String(row[block.xKey] ?? ""), labelWidth).length * 12 + 10));
  const barHeight = Math.max(block.height ?? 300, 210 + labelHeight);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || !data.length) return;
    const update = () => setChartWidth(node.getBoundingClientRect().width);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [data.length]);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setInView(true);
        observer.disconnect();
      }
    }, { threshold: 0.15 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [data.length]);

  const seriesLabel = (key: string, label: string) => /^(pre[- ]?course|precurso|antes del curso)$/i.test(label) ? t("report.impact.preCourse") : /^(post[- ]?course|postcurso|después del curso)$/i.test(label) ? t("report.impact.postCourse") : /above average\s*\/\s*excellent/i.test(label) ? t("report.impact.favorableLegend") : label;
  if (!data.length) return <div>{block.title && <h3 className={`${headingClassName} font-bold`}>{block.title}</h3>}<p className="my-3 text-sm text-gray-500">{t("reportRenderer.noData")}</p></div>;

  return (
    <div>
      {(block.title || showExport) && (
        <div className="mb-3 flex items-center justify-between">
          {block.title && <h3 className={`${headingClassName} font-bold text-gray-800`}>{block.title}</h3>}
          {showExport && <ChartExportButtons containerRef={containerRef} filename={filename} />}
        </div>
      )}
      {block.description && <p className="mb-2 text-xs text-gray-500">{block.description}</p>}

      <div ref={containerRef}>
        <ResponsiveContainer width="100%" height={block.chartType === "bar" ? barHeight : block.height ?? 300}>
          {block.chartType === "bar" ? (
            <BarChart data={displayData} margin={{ right: 16 }}>
              <CartesianGrid vertical={false} stroke="#eceae4" />
              <XAxis dataKey={block.xKey} interval={0} height={labelHeight} tick={<WrappedHorizontalTick maxLength={labelWidth} />} tickLine={false} axisLine={false} />
              <YAxis tick={{ fill: INK, fontSize: 12 }} tickLine={false} axisLine={false} />
              <Tooltip formatter={value => typeof value === "number" ? formatDisplayNumber(value) : value} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
              <Legend />
              {block.series.map((s) => (
                <Bar key={s.key} dataKey={s.key} name={seriesLabel(s.key, s.label)} fill={s.color} radius={[4, 4, 0, 0]} isAnimationActive={inView} animationBegin={150} animationDuration={900}>{barColors?.length ? data.map((_, index) => <Cell key={index} fill={barColors[index % barColors.length] ?? s.color} />) : null}</Bar>
              ))}
            </BarChart>
          ) : block.chartType === "line" ? (
            <LineChart data={displayData} margin={{ right: 16 }}>
              <CartesianGrid vertical={false} stroke="#eceae4" />
              <XAxis dataKey={block.xKey} tick={{ fill: INK, fontSize: 12 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fill: INK, fontSize: 12 }} tickLine={false} axisLine={false} />
              <Tooltip formatter={value => typeof value === "number" ? formatDisplayNumber(value) : value} />
              <Legend />
              {block.series.map((s) => (
                <Line key={s.key} type="monotone" dataKey={s.key} name={seriesLabel(s.key, s.label)} stroke={s.color} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={inView} animationBegin={150} animationDuration={900} />
              ))}
            </LineChart>
          ) : (
            <PieChart>
              <Tooltip formatter={value => typeof value === "number" ? formatDisplayNumber(value) : value} />
              <Legend />
              <Pie data={displayData} dataKey={block.series[0]?.key ?? ""} nameKey={block.xKey} outerRadius="75%" label isAnimationActive={inView} animationBegin={150} animationDuration={900}>
                {data.map((_, i) => (
                  <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length] ?? brandColors.blue} />
                ))}
              </Pie>
            </PieChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
