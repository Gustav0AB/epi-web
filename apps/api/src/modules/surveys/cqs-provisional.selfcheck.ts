import assert from "node:assert/strict";
import { cqsProvisional } from "./cqs-provisional.js";
const numeric = [1,2,3,4,5].map(value => ({ value: String(value), count: value === 4 ? 3 : value === 5 ? 5 : 1 }));
assert.deepEqual(cqsProvisional("overall_satisfaction", numeric), { favorable: 8, total: 11, percentage: 8/11*100, rule: "Respuestas 4 o 5 / respuestas válidas × 100", provisional: true });
assert.equal(cqsProvisional("activity_satisfaction", numeric)?.percentage, 8/11*100);
assert.equal(cqsProvisional("instructor_satisfaction", numeric)?.favorable, 8);
assert.equal(cqsProvisional("recommendation", [{value:"YES",count:8},{value:"MAYBE",count:1},{value:"NO",count:1}])?.percentage,8/9*100);
assert.equal(cqsProvisional("overall_satisfaction", [...numeric,{value:"No aplica",count:2}]),null);
assert.equal(cqsProvisional("overall_satisfaction", [{value:"5",count:1}]),null);
assert.equal(cqsProvisional("recommendation", [{value:"YES",count:0},{value:"NO",count:0}])?.percentage,null);
assert.equal(cqsProvisional("testimonial", numeric),null);
// N/A is excluded from the activity denominator, even if it has responses.
const activities = [{ value: "N/A", count: 2 }, { value: "Poor", count: 0 }, { value: "Below Average", count: 0 }, { value: "Average", count: 1 }, { value: "Above Average", count: 2 }, { value: "Excellent", count: 5 }];
assert.equal(cqsProvisional("activity_satisfaction", activities)?.percentage, 7 / 8 * 100);
assert.equal(cqsProvisional("overall_satisfaction", activities), null);
const instructors = [{ value: "Needs Improvement", count: 1 }, { value: "Below Average", count: 1 }, { value: "Good", count: 1 }, { value: "Above Average", count: 2 }, { value: "Exceeds Expectations", count: 5 }];
assert.equal(cqsProvisional("instructor_satisfaction", instructors)?.percentage, 70);
assert.equal(cqsProvisional("instructor_satisfaction", [...instructors, { value: "Unrecognized", count: 0 }]), null);
console.log("CQS provisional: favorable, valid, zero and ambiguous options verified");
