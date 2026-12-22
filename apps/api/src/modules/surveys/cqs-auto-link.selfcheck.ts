import assert from "node:assert/strict";
import { uniqueCqsCourse } from "./cqs-auto-link.js";
const courses = [
  { id: "a", school: "Escuela Azul", activity: "Campamento" },
  { id: "b", school: "Escuela Verde", activity: "Campamento" },
];
assert.equal(uniqueCqsCourse(courses, "  ESCUELA   AZUL ", "campamento")?.id, "a");
assert.equal(uniqueCqsCourse(courses, "Escuela Azul", "Otra actividad"), null);
assert.equal(uniqueCqsCourse([...courses, { ...courses[0]!, id: "c" }], "Escuela Azul", "Campamento"), null);
assert.equal(uniqueCqsCourse([], "Escuela Azul", "Campamento"), null);
console.log("✓ CQS course association requires a unique matching group and activity");

const { groupMigratedCqsResponse } = await import("./cqs-auto-link.js");
const definition = { id: "cqs", siteId: "site", instrumentKind: "CQS", programName: "Local", activityName: "Campamento", cqsMapping: { groupQuestion: "group", participantTypeQuestion: "", instructors: [], courseQuestions: ["q"] } };
const raw = { formID: "form", submissionID: "submission", created_at: "2026-06-15 12:00:00", participant: { id: "participant", school: "Escuela Azul" }, answers: [{ questionId: "group", value: "Escuela Azul" }] };
let membershipCreated = false;
let candidates = [courses[0]!];
const tx: any = {
 $queryRaw: async () => [],
 submission: { findUnique: async () => ({ id: "response", surveyDefinition: definition, courseMembership: null, autoCourseDisabled: false, reviewExcluded: false, isDuplicate: false, responseFingerprint: "fp", surveyMoment: "CQS", rawJsonData: raw, contextRevision: 0 }), updateMany: async () => ({ count: 1 }) },
 courseEdition: { findMany: async () => candidates, findFirst: async () => ({ id: "a" }), update: async () => ({}) },
 courseComplement: { upsert: async () => ({}) },
 courseApplication: { upsert: async (args: any) => ({ id: "app", ...args.create }) },
 courseMembership: { create: async () => { membershipCreated = true; } },
 auditLog: { create: async () => ({}) },
};
assert.equal(await groupMigratedCqsResponse(tx, "cqs", "submission"), "linked");
assert.equal(membershipCreated, true);
membershipCreated = false;
candidates = [courses[0]!, { ...courses[0]!, id: "other" }];
assert.equal(await groupMigratedCqsResponse(tx, "cqs", "submission"), "review");
assert.equal(membershipCreated, false);
console.log("✓ CQS without a group date links only when the course is unambiguous");

// A configured response activity takes precedence over the legacy fixed name.
Object.assign(definition.cqsMapping, { activityQuestion: "activity" });
raw.answers.push({ questionId: "activity", value: "Excursión" });
Object.assign(raw, { activityContext: { original: "Excursión", activity: "Excursión", needsReview: false } });
candidates = [{ ...courses[0]!, activity: "Excursión" }];
membershipCreated = false;
assert.equal(await groupMigratedCqsResponse(tx, "cqs", "submission"), "linked");
assert.equal(membershipCreated, true);
Object.assign(raw, { activityContext: { original: null, activity: null, needsReview: true } });
membershipCreated = false;
assert.equal(await groupMigratedCqsResponse(tx, "cqs", "submission"), "review");
assert.equal(membershipCreated, false);
