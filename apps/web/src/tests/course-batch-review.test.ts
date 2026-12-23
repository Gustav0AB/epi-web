import { describe, expect, it } from "vitest";
import { batchRowValid } from "../features/surveys/CourseBatchReviewModal";
import type { CourseSubmissionDto } from "@epi/shared";
const response = (surveyMoment: string, reviewExcluded = false) => ({ surveyMoment, reviewExcluded }) as CourseSubmissionDto;
const base = { responses: [response("PRE"), response("POST")], school: "A", schools: ["A", "B"], isOpenPublic: false, participants: "12" };
describe("batch course review", () => {
 it("requires a selected school, positive participants and both response moments", () => {
  expect(batchRowValid(base)).toBe(true);
  expect(batchRowValid({ ...base, school: "" })).toBe(false);
  expect(batchRowValid({ ...base, participants: "0" })).toBe(false);
  expect(batchRowValid({ ...base, responses: [response("PRE"), response("POST", true)] })).toBe(false);
 });
 it("permits a course open to the public without a main school", () => {
  expect(batchRowValid({ ...base, school: "", isOpenPublic: true })).toBe(true);
 });
});
