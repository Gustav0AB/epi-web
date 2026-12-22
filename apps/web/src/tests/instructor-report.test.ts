import { describe, expect, it } from "vitest";
import { answerDistribution, instructorComparisons, instructorCoursesWithData, type InstructorResults } from "../features/instructors/instructor-report";
const result: InstructorResults = { instructor: { id: "i", name: "Ana" }, commentsAvailable: false, courses: [
  { courseId: "a", courseName: "Course A", school: "School", responses: 3, needsReview: 0, questions: [{ id: "q1", text: "Support", type: "LIKERT", version: 1, answered: 3, counts: { Good: 1, Excellent: 2 }, comments: [], proposal: { favorable: 3, total: 3, percentage: 100, rule: "" } }] },
  { courseId: "b", courseName: "Course B", school: "School", responses: 0, needsReview: 1, questions: [] },
] };
describe("instructor report", () => {
 it("shows only courses with usable instructor answers", () => { expect(instructorCoursesWithData(result).map(item => item.courseId)).toEqual(["a"]); });
 it("combines only matching configured questions using their valid response totals", () => {
  const otherCourse = { ...result.courses[0]!, courseId: "c", responses: 1, questions: [{ ...result.courses[0]!.questions[0]!, answered: 1, proposal: { favorable: 0, total: 1, percentage: 0, rule: "" } }] };
  expect(instructorComparisons([{ ...result, courses: [result.courses[0]!, otherCourse] }])[0]!.instructors[0]).toMatchObject({ favorable: 3, total: 4, percentage: 75 });
 });
 it("keeps each answer option's own count", () => { expect(answerDistribution(result.courses[0]!.questions[0]!)).toEqual([{ option: "Good", count: 1 }, { option: "Excellent", count: 2 }]); });
});
