import { jotformDisplayText } from "./jotform-display";
import { useI18n } from "../../lib/i18n";
import type { CourseSubmissionDto } from "@epi/shared";
import { Table } from "@epi/ui";

type Submission = Pick<CourseSubmissionDto, "id" | "answers" | "reviewExcluded">;

export function CourseAnswerReview({ submissions, submissionId, onlyBlanks = false }: { submissions: Submission[]; submissionId?: string | null; onlyBlanks?: boolean }) {
  const { t } = useI18n();
  const rows = submissions.flatMap((submission, index) => {
    if (submissionId && submission.id !== submissionId || onlyBlanks && submission.reviewExcluded) return [];
    return submission.answers.filter(answer => !onlyBlanks || !answer.value.trim()).map(answer => ({
      id: JSON.stringify([submission.id, answer.questionId]),
      submission: `${t("review.submission")} ${index + 1}`,
      excluded: submission.reviewExcluded,
      question: answer.text,
      value: answer.value,
    }));
  });
  return <Table rows={rows} pageSize={10} keyExtractor={row => row.id} emptyText={onlyBlanks ? t("review.noBlank") : t("review.noAnswers")} columns={[
    { key: "submission", header: t("review.submission"), render: row => <div>{row.submission}{row.excluded && <p className="text-xs">{t("review.excluded")}</p>}</div> },
    { key: "question", header: t("review.question"), render: row => <p className="max-w-md whitespace-normal">{jotformDisplayText(row.question)}</p> },
    { key: "value", header: t("review.answer"), render: row => <p className={row.value.trim() ? "max-w-md whitespace-pre-wrap break-words" : "text-amber-700"}>{row.value.trim() ? jotformDisplayText(row.value) : t("review.unanswered")}</p> },
  ]} />;
}
