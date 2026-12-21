import assert from "node:assert/strict";
import { sameJotformAnswers } from "./answer-change-comparison.js";
import { liftIdentifiers, normalizeJotform } from "./surveys.service.js";
const original = { id: "1", form_id: "f", created_at: "2026-01-01", answers: { "1": { name: "q", answer: "yes" } } };
const saved = liftIdentifiers(normalizeJotform(original));
assert.equal(sameJotformAnswers(saved, { ...original, updated_at: "2027-01-01" }), true);
assert.equal(sameJotformAnswers(saved, { ...original, answers: { "1": { name: "q", answer: "no" } } }), false);
assert.equal(sameJotformAnswers({ broken: true }, original), false);
console.log("✓ Jotform answer comparison ignores metadata and detects changed answers");
