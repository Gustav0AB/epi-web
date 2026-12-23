import { describe, expect, it } from "vitest";
import type { CourseSubmissionDto } from "@epi/shared";
import { groupCorrectionRows } from "../features/surveys/CourseGroupingCorrection";
const row = (id: string, school: string, date: string, activity: string, moment: string) => ({ id, schoolContext: { school, groupingDate: date }, activityContext: { activity }, confirmedContext: null, surveyMoment: moment, submittedAt: null }) as unknown as CourseSubmissionDto;
describe("course grouping correction", () => {
 it("keeps distinct schools, dates, activities and moments visible while combining identical responses", () => {
  const groups = groupCorrectionRows([row("1", "A", "2026-01-01", "Visita", "PRE"), row("2", "A", "2026-01-01", "Visita", "PRE"), row("3", "B", "2026-01-02", "Taller", "POST")]);
  expect(groups).toHaveLength(2);
  expect(groups[0]).toMatchObject({ school: "A", date: "2026-01-01", moment: "PRE", ids: ["1", "2"] });
  expect(groups[1]).toMatchObject({ school: "B", date: "2026-01-02", originalActivity: "Taller", moment: "POST", ids: ["3"] });
 });
 it("retains missing context for manual correction", () => {
  expect(groupCorrectionRows([row("1", "", "", "", "UNKNOWN")])[0]).toMatchObject({ school: "", date: "", originalActivity: "", moment: "UNKNOWN" });
 });
});
