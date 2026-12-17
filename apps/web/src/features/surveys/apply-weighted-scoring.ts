import { activeAnalysisWeights, configuredForAnalysis, questionClassification, scoringGroups, setAssistantScoring, type AnalysisWeights, type SurveySetupQuestion } from "@epi/shared";
import { weightedMaximum } from "./SetupWeightsTable";

/** Changes only the editable draft; historical versions are never modified. */
export function applyWeightedScoring<T extends SurveySetupQuestion & { options: string[] }>(questions: T[], weights: AnalysisWeights): T[] {
  const active = activeAnalysisWeights(questions, weights, "pre_post", true);
  const groups = scoringGroups(questions.filter(question => configuredForAnalysis(question, "pre_post")));
  return questions.reduce((current, question) => {
    if (!configuredForAnalysis(question, "pre_post")) return current;
    const classification = questionClassification(question);
    const group = groups.find(item => item.category === classification?.category && item.subcategory === classification?.subcategory);
    if (!group) return current;
    const maximum = weightedMaximum(group.category, group.subcategory, group.questionCount, active.categoryWeights, active.subcategoryWeights);
    if (!maximum) return current;
    const existing = question.analysisScoring?.find(rule => rule.analysisType === "pre_post");
    if (existing?.scoringMode === "option_scores" || existing?.scoringMode === "numeric_range") {
      // Preserve custom scoring instead of silently converting its meaning.
      if (existing.scoringMode === "option_scores" && (existing.maxScore == null || existing.maxScore <= 0)) return current;
      const optionScores = existing.optionScores?.map(option => ({ ...option, score: option.score == null ? null : option.score / existing.maxScore! * maximum.perQuestion }));
      return current.map(item => item.externalId !== question.externalId ? item : { ...item, analysisScoring: item.analysisScoring!.map(rule => rule.analysisType !== "pre_post" ? rule : { ...rule, maxScore: maximum.perQuestion, ...(optionScores ? { optionScores } : {}) }) });
    }
    return setAssistantScoring(current, question.externalId, "pre_post", { maxScore: maximum.perQuestion });
  }, questions);
}
