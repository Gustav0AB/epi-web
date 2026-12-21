import { expect, it } from "vitest";
import type { CourseQuestionObservation } from "@epi/shared";
import { classifyCourseQuestions } from "../features/surveys/course-other-questions";

it("excludes categories without comparable responses while leaving unanswered questions out of the other list", () => {
  const item = (id: string, category: string, pre: number, post: number, role = "SCORED"): CourseQuestionObservation => ({ id, definitionId: "v1", text: id, type: "LIKERT", role, category, pre, post });
  const rows = [item("both", "Learning", 2, 2), item("single", "Learning", 1, 0), item("post", "Behavior", 0, 3), item("other", "Other", 2, 2), item("info", "Learning", 0, 0, "INFORMATIONAL"), item("none", "Knowledge", 0, 0)];
  const result = classifyCourseQuestions(rows);
  expect([...result.hiddenCategories]).toEqual(["Behavior", "Other", "Knowledge"]);
  expect(result.otherQuestions.map(row => row.id)).toEqual(["single", "post", "other", "info"]);
});
