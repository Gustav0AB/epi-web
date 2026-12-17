import { describe, expect, it } from "vitest";
import { scaleOptionPoints, type AnalysisWeights, type SurveySetupQuestion } from "@epi/shared";
import { applyWeightedScoring } from "../features/surveys/apply-weighted-scoring";

const weights: AnalysisWeights = [{ analysisType: "pre_post", categoryWeights: [{ category: "Knowledge", weight: 15 }], subcategoryWeights: [{ category: "Knowledge", subcategory: "A", weight: 30 }, { category: "Knowledge", subcategory: "B", weight: 50 }, { category: "Knowledge", subcategory: "C", weight: 20 }] }];
const question = (id: string, subcategory: string): SurveySetupQuestion & { options: string[] } => ({ externalId: id, text: id, type: "LIKERT", role: "SCORED", options: ["1", "2", "3", "4", "5"], classification: { category: "Knowledge", subcategory }, analysisParticipation: [{ analysisType: "pre_post", enabled: true }], analysisScoring: [{ analysisType: "pre_post", maxScore: 5, correctAnswer: null, scoringMode: "ordered_scale", inverse: true, scaleOptions: ["1", "2", "3", "4", "5"] }] });
describe("weighted scoring draft", () => {
 it("sets full precision maximums and distributes scale options without changing the source", () => {
   const rows = [...Array.from({length: 5}, (_, i) => question(`a${i}`, "A")), ...Array.from({length: 2}, (_, i) => question(`b${i}`, "B")), ...Array.from({length: 7}, (_, i) => question(`c${i}`, "C"))];
   const result = applyWeightedScoring(rows, weights);
   expect(result[0]!.analysisScoring![0]!.maxScore).toBe(0.9);
   expect(result[5]!.analysisScoring![0]!.maxScore).toBe(3.75);
   expect(result[7]!.analysisScoring![0]!.maxScore).toBe(3 / 7);
   const rule = result[0]!.analysisScoring![0]!;
   expect(scaleOptionPoints(rule.scaleOptions!, rule.maxScore, rule.inverse).map(item => item.score)).toEqual([0.18000000000000002, 0.36000000000000004, 0.54, 0.7200000000000001, 0.9]);
   expect(rows[0]!.analysisScoring![0]!.maxScore).toBe(5);
 });
});
