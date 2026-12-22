import { describe, expect, it } from "vitest";
import { applyCqsBulkChanges } from "../features/surveys/cqs-bulk-edit";
import { emptyCqsMapping } from "../features/surveys/CqsMappingEditor";

describe("edición masiva CQS", () => {
  it("asigna preguntas al curso y al uso de actividades sin modificar identificadores", () => {
    const input = { ...emptyCqsMapping(), groupQuestion: "group" };
    const result = applyCqsBulkChanges(input, ["a", "b", "group"], "course", "activity_satisfaction");
    expect(result.mapping.courseQuestions).toEqual(["a", "b"]);
    expect(result.mapping.reportUses).toHaveLength(2);
    expect(result.mapping.groupQuestion).toBe("group");
    expect(result.skipped).toHaveLength(1);
    expect(input.courseQuestions).toEqual([]);
  });
  it("protege la pregunta identificadora de actividad en cambios masivos", () => {
    const result = applyCqsBulkChanges({ ...emptyCqsMapping(), activityQuestion: "activity" }, ["activity", "other"], "course", "none");
    expect(result.mapping.activityQuestion).toBe("activity");
    expect(result.mapping.courseQuestions).toEqual(["other"]);
    expect(result.skipped.map(item => item.id)).toEqual(["activity"]);
  });
  it("protege usos únicos e instructores sin identificar", () => {
    const input = { ...emptyCqsMapping(), groupQuestion: "group" };
    const unique = applyCqsBulkChanges(input, ["a", "b"], "course", "recommendation");
    expect(unique.changed).toEqual(["a"]);
    expect(unique.skipped.map(item => item.id)).toEqual(["b"]);
    const noInstructor = applyCqsBulkChanges(input, ["a"], "instructor0", "instructor_satisfaction");
    expect(noInstructor.changed).toEqual([]);
  });
  it("limpia el uso incompatible y evita la reasignación automática", () => {
    const input = { ...emptyCqsMapping(), courseQuestions: ["a"], reportUses: [{ questionId: "a", use: "activity_satisfaction" as const }] };
    const result = applyCqsBulkChanges(input, ["a"], "professional", "keep");
    expect(result.mapping.reportUses).toEqual([]);
    expect(result.mapping.professionalDevelopmentQuestions).toEqual(["a"]);
    expect(result.mapping.autoInstructorReviewedIds).toContain("a");
  });
});
