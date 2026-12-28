import type { QuestionVisibility, SurveySetupQuestion } from "@epi/shared";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";

type Question = Pick<SurveySetupQuestion, "externalId" | "text" | "role" | "momentMappings">;
export function QuestionVisibilityRules({ visibility, questions }: { visibility: QuestionVisibility; questions: Question[] }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  return <div className="space-y-2 rounded bg-amber-50 p-3 text-sm text-gray-800">
    {visibility.hidden && <p>{sgeTranslate("languageAudit.318")}</p>}
    {!visibility.rules.length && <p>{sgeTranslate("languageAudit.319")}</p>}
    {visibility.rules.map((rule, index) => <div key={`${rule.id}-${index}`}>
      <p className="font-medium">{rule.action === "show" ? "Mostrar" : "Ocultar"}{" "}{sgeTranslate("languageAudit.320")}{" "}{rule.link.toLowerCase() === "any" ? "alguna de las condiciones" : "todas las condiciones"}:</p>
      <ul className="list-inside list-disc break-words">{rule.terms.map((term, termIndex) => {
        const source = questions.find(question => question.externalId === term.field);
        const moment = source?.role === "MOMENT" ? source.momentMappings?.find(mapping => mapping.value === term.value)?.moment : undefined;
        return <li key={termIndex}>{source?.text ?? "Campo no reconocido"} · {term.operator} · {term.value}{moment ? ` (momento ${moment})` : ""}</li>;
      })}</ul>
    </div>)}
  </div>;
}
