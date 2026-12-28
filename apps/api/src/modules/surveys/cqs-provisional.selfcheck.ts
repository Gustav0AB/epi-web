import assert from "node:assert/strict";
import { cqsProvisional } from "./cqs-provisional.js";
for (const length of [3, 4, 5, 6]) {
 const options = Array.from({ length }, (_, index) => ({ value: `opción ${index + 1}`, count: index + 1 }));
 const expected = length + length - 1;
 for (const use of ["overall_satisfaction", "activity_satisfaction", "instructor_satisfaction"]) {
  assert.equal(cqsProvisional(use, options)?.favorable, expected);
  assert.equal(cqsProvisional(use, options, { inverse: false })?.favorable, 3);
  assert.equal(cqsProvisional(use, options, { favorableOptions: [options[0]!.value] })?.favorable, expected);
 }
}
const choices = [{value:"No",count:1},{value:"Sí",count:3}];
assert.equal(cqsProvisional("recommendation", choices), null);
assert.equal(cqsProvisional("recommendation", choices, { favorableOptions: ["Sí"] })?.percentage, 75);
assert.equal(cqsProvisional("activity_satisfaction", [{value:"única",count:1}]), null);
console.log("CQS ordered scales and explicit recommendation verified");
