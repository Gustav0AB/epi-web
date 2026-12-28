import { jotformDisplayText } from "../surveys/jotform-display";
import { useRef, useState } from "react";
import epiLogo from "../../assets/logo.svg";
import epiLogoText from "../../assets/logo-text.svg";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@epi/ui";
import { brandColors } from "../../config/theme";
import { useI18n } from "../../lib/i18n";
import { answerDistribution, instructorComparisons, instructorCoursesWithData, type InstructorResults } from "./instructor-report";
import { WrappedVerticalTick, verticalAxisHeight } from "../reports/components/ChartAxisLabels";

type Props = { results: InstructorResults[]; title: string; subtitle?: string; filename: string };
export function InstructorReport({ results, title, subtitle, filename }: Props) {
  const { t } = useI18n();
  const root = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const comparisons = results.length > 1 ? instructorComparisons(results) : [];
  const pages = results.flatMap(result => instructorCoursesWithData(result).map(course => ({ instructor: result.instructor, course, commentsAvailable: result.commentsAvailable })));
  async function download() {
    if (!root.current) return;
    setError(""); setBusy(true);
    try { const { downloadInstructorReportPdf } = await import("./instructor-report-pdf"); await downloadInstructorReportPdf(root.current, title, filename); }
    catch (reason) { setError(reason instanceof Error ? reason.message : t("instructors.reportError")); }
    finally { setBusy(false); }
  }
  if (!pages.length) return <p>{t("instructors.noResults")}</p>;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{t("instructors.preview")}</h2><Button variant="secondary" loading={busy} onClick={() => void download()}>{t("documentReport.downloadPdf")}</Button></div>
    {error && <p role="alert" className="text-danger">{error}</p>}
    <div ref={root} className="mx-auto max-w-[794px] space-y-5">
      {comparisons.map(comparison => <article data-instructor-report-page key={`comparison:${comparison.id}`} className="overflow-hidden border border-gray-200 bg-white">
        <header className="bg-[#75b2c5] px-6 py-5 text-white"><div className="flex items-center gap-2" aria-label="Ecology Project International"><img src={epiLogo} alt="" className="h-10 w-auto brightness-0 invert" /><img src={epiLogoText} alt="Ecology Project International" className="h-auto w-36 brightness-0 invert" /></div><h3 className="mt-2 text-2xl font-bold">{title}</h3>{subtitle && <p className="text-sm">{subtitle}</p>}</header>
        <div className="space-y-3 p-6"><h4 className="font-semibold">{jotformDisplayText(comparison.text)}</h4><p className="text-sm text-gray-600">{t("instructors.comparisonNote")}</p>
          <div style={{ height: verticalAxisHeight(comparison.instructors.map(item => item.name)) }}><ResponsiveContainer width="100%" height="100%"><BarChart data={comparison.instructors} layout="vertical" margin={{ right: 25 }}><CartesianGrid horizontal={false} stroke="#e5e7eb" /><XAxis type="number" domain={[0, 100]} unit="%" /><YAxis type="category" dataKey="name" width={160} interval={0} tick={<WrappedVerticalTick />} /><Tooltip /><Bar dataKey="percentage" name={t("instructors.favorable")} fill={brandColors.blue} isAnimationActive={false} /></BarChart></ResponsiveContainer></div>
          <ul className="space-y-1 text-sm">{comparison.instructors.map(item => <li key={item.name}>{item.name}: {item.percentage}% ({item.favorable}/{item.total})</li>)}</ul>
        </div></article>)}
      {pages.map(({ instructor, course, commentsAvailable }) => <article data-instructor-report-page key={`${instructor.id}:${course.courseId}`} className="overflow-hidden border border-gray-200 bg-white">
        <header className="bg-[#75b2c5] px-6 py-5 text-white"><div className="flex items-center gap-2" aria-label="Ecology Project International"><img src={epiLogo} alt="" className="h-10 w-auto brightness-0 invert" /><img src={epiLogoText} alt="Ecology Project International" className="h-auto w-36 brightness-0 invert" /></div><h3 className="mt-2 text-2xl font-bold">{title}</h3>{subtitle && <p className="text-sm">{subtitle}</p>}</header>
        <div className="bg-[#EF8200] px-6 py-2 text-white"><strong>{instructor.name}</strong> · {course.courseName} · {course.school}</div>
        <div className="space-y-6 p-6"><p className="text-sm text-gray-700">{t("instructors.responses")}: {course.responses} · {t("instructors.needsReview")}: {course.needsReview}</p>
          <p className="text-sm text-gray-600">{t("instructors.reportNote")}</p>
          {course.questions.filter(question => question.answered > 0).map(question => {
            const distribution = answerDistribution(question).map(item => ({ ...item, option: jotformDisplayText(item.option) }));
            return <section key={question.id} className="border-t border-gray-200 pt-4"><h4 className="font-semibold">{jotformDisplayText(question.text)}</h4><p className="mt-1 text-sm text-gray-600">{t("instructors.answered")}: {question.answered}</p>
              {question.proposal?.percentage != null && <p className="mt-1 text-sm font-semibold text-primary">{t("instructors.favorable")}: {Math.ceil(question.proposal.percentage * 100) / 100}% ({question.proposal.favorable}/{question.proposal.total})</p>}
              {distribution.length > 0 && <><div className="mt-3 w-full" style={{ height: verticalAxisHeight(distribution.map(item => item.option)) }}><ResponsiveContainer width="100%" height="100%"><BarChart data={distribution} layout="vertical" margin={{ left: 0, right: 20 }}><CartesianGrid horizontal={false} stroke="#e5e7eb" /><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="option" width={160} interval={0} tick={<WrappedVerticalTick />} /><Tooltip /><Bar dataKey="count" name={t("instructors.responses")} fill={brandColors.blue} isAnimationActive={false} /></BarChart></ResponsiveContainer></div><p className="mt-2 text-xs text-gray-700">{distribution.map(item => `${item.option}: ${item.count}`).join(" · ")}</p></>}
              {question.type === "OPEN_TEXT" && commentsAvailable && question.comments.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{question.comments.map((comment, index) => <li key={index}>{jotformDisplayText(comment)}</li>)}</ul>}
            </section>;
          })}
        </div>
      </article>)}
    </div>
  </div>;
}
