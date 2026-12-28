import assert from "node:assert/strict";
import { extractCqsObservations, type CqsMapping } from "./cqs-extraction.js";
import type { ResultsDefinition, ResultsReceipt } from "./course-results.js";

const ids = ["group", "role", "instructor1", "instructor2", "q1", "q2", "general"];
const definition: ResultsDefinition = { id: "v1", instrumentName: "CQS", version: 1, configurationVersion: 4, instrumentKind: "CQS", questions: ids.map(id => ({ id, externalId: id, text: id, type: "ONE_ANSWER", role: "INFORMATIONAL", options: [], classification: null, analysisParticipation: null, analysisScoring: null, sourceContext: null, weight: null })) };
const mapping: CqsMapping = { groupQuestion: "group", participantTypeQuestion: "role", instructors: [{ nameQuestion: "instructor1", questionIds: ["q1"] }, { nameQuestion: "instructor2", questionIds: ["q2"] }], courseQuestions: ["general"] };
const receipt = (answers: { questionId: string; value: string }[], extras: Partial<ResultsReceipt> = {}): ResultsReceipt => ({ definition, moment: "CQS", excluded: false, contextPending: false, rawJsonData: { answers }, ...extras });
const values = [{questionId:"group",value:"Grupo A"},{questionId:"role",value:"Student"},{questionId:"instructor1",value:"Ana"},{questionId:"q1",value:"Excellent"},{questionId:"instructor2",value:"Luis"},{questionId:"q2",value:"Good"},{questionId:"general",value:"5"}];
const before = JSON.stringify(values);
const output = extractCqsObservations(definition, [receipt(values)], mapping);
assert.equal(output.observations.length, 1);
assert.deepEqual(output.observations[0]!.instructors.map(instructor => [instructor.name, instructor.answers[0]!.values]), [["Ana",["Excellent"]],["Luis",["Good"]]]);
assert.equal(JSON.stringify(values), before);
const reversed = values.map(answer => answer.questionId === "instructor1" ? {...answer,value:"Luis"} : answer.questionId === "instructor2" ? {...answer,value:"Ana"} : answer);
assert.deepEqual(extractCqsObservations(definition,[receipt(reversed)],mapping).observations[0]!.instructors.map(item => item.name),["Luis","Ana"]);
const same = values.map(answer => answer.questionId === "instructor2" ? {...answer,value:" ANA "} : answer);
assert.equal(extractCqsObservations(definition,[receipt(same)],mapping).review.ambiguousInstructor,1);
assert.equal(extractCqsObservations(definition,[receipt(values,{excluded:true}),receipt(values,{contextPending:true}),receipt(values,{moment:"PRE"})],mapping).observations.length,0);
assert.throws(() => extractCqsObservations(definition, [], { ...mapping, courseQuestions: ["q1"] }));
assert.throws(() => extractCqsObservations(definition, [], { ...mapping, groupQuestion: "missing" }));
const thirdDefinition = { ...definition, questions: [...definition.questions, ...["instructor3", "q3"].map(id => ({...definition.questions[0]!, id, externalId: id, text: id}))] };
const thirdMapping = { ...mapping, instructors: [...mapping.instructors, { nameQuestion: "instructor3", questionIds: ["q3"] }] };
const third = extractCqsObservations(thirdDefinition, [{ ...receipt([...values, {questionId:"instructor3",value:"María"},{questionId:"q3",value:"Excellent"}]), definition: thirdDefinition }], thirdMapping);
assert.deepEqual(third.observations[0]!.instructors.map(item => item.name), ["Ana", "Luis", "María"]);
const noInstructor = { ...mapping, participantTypeQuestion: "", instructors: [] };
assert.equal(extractCqsObservations(definition, [receipt(values)], noInstructor).observations[0]!.instructors.length, 0);
const teacherMapping = { ...mapping, participantTypeQuestion: "", courseQuestions: [], professionalDevelopmentQuestions: ["general"] };
const teacher = extractCqsObservations(definition, [receipt(values)], teacherMapping);
assert.equal(teacher.observations[0]!.participantType, "Sin especificar");
assert.deepEqual(teacher.observations[0]!.professionalDevelopmentAnswers, [{ questionId: "general", values: ["5"] }]);
console.log("CQS extraction: IDs, instructor slots, ambiguity and exclusions verified");

const { complementaryResults } = await import("./complementary-results.js");
const qualityDefinition = { ...definition, cqsMapping: { ...teacherMapping, courseQuestions: ["q1"], instructors: [{ nameQuestion: "instructor1", questionIds: [] }] }, questions: definition.questions.map(q => ({ ...q, options: ["Excellent", "5"] })) };
const primary = { courseId: "course", name: "Curso", primaryDefinitionId: "learning", aggregates: [] } as unknown as import("@epi/shared").CourseResultsDto;
const quality = complementaryResults(primary, qualityDefinition, [receipt(values)]);
assert.deepEqual(quality.distributions.map(q => [q.text, q.cqsRole]), [["q1", "course"], ["general", "professionalDevelopment"]]);
assert.equal(quality.distributions.find(q => q.text === "general")!.answered, 1);

const commentsDefinition = { ...qualityDefinition, questions: qualityDefinition.questions.map(q => q.id === "general" ? { ...q, type: "OPEN_TEXT", options: [] } : q) };
const commentsReceipt = [{ ...receipt(values), definition: commentsDefinition }];
const hiddenComments = complementaryResults(primary, commentsDefinition, commentsReceipt);
assert.equal(hiddenComments.distributions.find(q => q.id === "general")!.answered, 1);
assert.deepEqual(hiddenComments.distributions.find(q => q.id === "general")!.comments, []);
assert.equal(hiddenComments.distributions.find(q => q.id === "general")!.commentsAvailable, false);
const visibleComments = complementaryResults(primary, commentsDefinition, commentsReceipt, true);
assert.deepEqual(visibleComments.distributions.find(q => q.id === "general")!.comments, ["5"]);

const quoteDefinition = { ...definition, cqsMapping: { ...mapping, participantTypeQuestion: "role", participantNameQuestion: "name", courseQuestions: ["quote"], reportUses: [{ questionId: "quote", use: "testimonial" }] }, questions: [...definition.questions, { ...definition.questions[0]!, id: "name", externalId: "name", text: "Your Name", type: "OPEN_TEXT" }, { ...definition.questions[0]!, id: "quote", externalId: "quote", text: "Experience", type: "OPEN_TEXT" }] };
const quoteReceipts = [
 { ...receipt([...values, { questionId: "name", value: "Ana" }, { questionId: "quote", value: "Primera cita" }]), definition: quoteDefinition, submissionId: "one" },
 { ...receipt([...values, { questionId: "name", value: "Luis" }, { questionId: "quote", value: "Segunda cita" }]), definition: quoteDefinition, submissionId: "two" },
 { ...receipt([...values, { questionId: "name", value: "Excluida" }, { questionId: "quote", value: "No visible" }], { excluded: true }), definition: quoteDefinition, submissionId: "three" },
];
const quotes = complementaryResults(primary, quoteDefinition, quoteReceipts, true).testimonials;
assert.deepEqual(quotes, [{ submissionId: "one", questionId: "quote", name: "Ana", text: "Primera cita" }, { submissionId: "two", questionId: "quote", name: "Luis", text: "Segunda cita" }]);
assert.equal(complementaryResults(primary, quoteDefinition, quoteReceipts, false).testimonials, undefined);

// A CQS with responses but no course assignments exposes unassigned distributions
// without guessing report roles or including instructor questions.
const unassignedDefinition = { ...definition, cqsMapping: { ...mapping, courseQuestions: [] }, questions: definition.questions.map(q => ({ ...q, role: ["general", "q1", "q2"].includes(q.id) ? "SCORED" : "INFORMATIONAL", options: ["5", "Excellent", "Good"] })) };
const unassigned = complementaryResults(primary, unassignedDefinition, [{ ...receipt(values), definition: unassignedDefinition }]);
assert.deepEqual(unassigned.distributions.map(row => [row.id, row.cqsRole, row.answered, row.reportUse]), [["general", "unassigned", 1, undefined]]);
assert.equal(unassigned.distributions[0]!.proposal, undefined);

// Corrections affect calculations, never the original submission, and do not expose unmatched values to non-admin users.
const correctedDefinition = { ...definition, cqsMapping: { ...mapping, reportUses: [{ questionId: "general", use: "recommendation" }] }, questions: definition.questions.map(q => q.id === "general" ? { ...q, options: ["No", "Sí"] } : q) };
const sourceReceipt = { ...receipt([{ questionId: "general", value: "Claro" }]), definition: correctedDefinition };
const originalReceipt = JSON.stringify(sourceReceipt.rawJsonData);
const unresolved = complementaryResults(primary, correctedDefinition, [sourceReceipt], true).distributions[0]!;
assert.equal(unresolved.invalid, 1); assert.deepEqual(unresolved.invalidOptions, [{ value: "Claro", count: 1 }]);
const correction = { questionId: "general", scopeKey: "*", updatedAt: new Date("2026-01-01"), favorableOptions: ["Sí"], inverse: null, responseMappings: { Claro: "Sí" } };
const corrected = complementaryResults(primary, correctedDefinition, [sourceReceipt], true, [correction]).distributions[0]!;
assert.equal(corrected.invalid, 0); assert.equal(corrected.proposal?.percentage, 100);
assert.equal(JSON.stringify(sourceReceipt.rawJsonData), originalReceipt);
assert.equal(complementaryResults(primary, correctedDefinition, [sourceReceipt], false).distributions[0]!.invalidOptions, undefined);
const local = { ...correction, scopeKey: "course", updatedAt: new Date("2026-01-02"), favorableOptions: ["No"], responseMappings: { Claro: "No" } };
assert.equal(complementaryResults(primary, correctedDefinition, [sourceReceipt], true, [local, correction]).distributions[0]!.proposal?.percentage, 100);
const laterGlobal = { ...correction, updatedAt: new Date("2026-01-03"), favorableOptions: ["No"] };
assert.equal(complementaryResults(primary, correctedDefinition, [sourceReceipt], true, [local, laterGlobal]).distributions[0]!.proposal?.percentage, 0);
