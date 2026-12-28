import { useState } from "react";
import type { AnalysisType, SurveySetupQuestion } from "@epi/shared";
import { Button } from "@epi/ui";
import { applyAutomaticScoringProposal } from "./setup-scoring-proposal";
import { useI18n as useSgeStaticI18n } from "../../lib/i18n";

type Question = SurveySetupQuestion & { options: string[] };
export function ScoringProposal({ questions, analysis, onApply }: { questions: Question[]; analysis: AnalysisType; onApply: (questions: SurveySetupQuestion[]) => void }) {
  const { t: sgeTranslate } = useSgeStaticI18n();
  const [applied, setApplied] = useState<number | null>(null);
  return <section className="space-y-2 rounded border p-3">
    <h4 className="font-semibold">{sgeTranslate("languageAudit.324")}</h4>
    <p className="text-sm">{sgeTranslate("languageAudit.325")}</p>
    <Button variant="secondary" onClick={() => {
      const updated = applyAutomaticScoringProposal(questions, analysis);
      const count = updated.filter((question, index) => question !== questions[index]).length;
      if (count) onApply(updated);
      setApplied(count);
    }}>{sgeTranslate("languageAudit.326")}</Button>
    {applied !== null && <p role="status" className="text-sm">{applied > 0 ? `Puntuación aplicada a ${applied} escalas del borrador.` : "No hay escalas sin regla a las que aplicar una propuesta."}</p>}
  </section>;
}
