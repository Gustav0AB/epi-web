import assert from "node:assert/strict";
import { JotformFormsQuerySchema } from "@epi/shared";
import { prisma } from "../../db/prisma.js";
import { surveysRepository } from "./surveys.repository.js";

assert.deepEqual(JotformFormsQuerySchema.parse({}), { search: "", page: 1 });
for (const invalid of [{ page: "0" }, { page: "-1" }, { page: "1.5" }, { page: "NaN" }, { page: "100001" }, { accountId: "invalid" }, { search: "a".repeat(201) }, { page: ["1", "2"] }]) {
  assert.equal(JotformFormsQuerySchema.safeParse(invalid).success, false);
}
const accountId = "00000000-0000-4000-8000-000000000001";
const query = JotformFormsQuerySchema.parse({ accountId, search: "  Aprendizaje  ", page: "2" });
const row = { setupDraft: null as unknown, id: "form-11", title: "Aprendizaje", status: "ENABLED", labelIds: ["label-a"], createdAt: null, updatedAt: null, submissionCount: 12, lastSubmission: null, url: null, accountId, account: { name: "Cuenta A" }, importedAt: new Date(), syncedAt: new Date("2026-11-01T12:00:00Z") };
const drafts = ["draft-1", "draft-2"].map(id => ({ ...row, id, setupDraft: { instrumentName: id } }));
const configured = ["configured-1", "configured-2", "configured-3"].map(id => ({ ...row, id }));
const unconfigured = ["unconfigured-1", "unconfigured-2", "unconfigured-3"].map(id => ({ ...row, id }));
prisma.jotformAccount.findMany = (async () => [{ id: accountId, excludedLabelIds: ["blocked"] }]) as unknown as typeof prisma.jotformAccount.findMany;
const tx = { surveyDefinition: { findMany: async () => configured.map(item => ({ jotformFormId: item.id })) }, jotformForm: {
  count: async (args: { where: any }) => args.where.setupDraft.not ? (args.where.id.in ? 0 : drafts.length) : args.where.id.in ? configured.length : unconfigured.length,
  findMany: async (args: { where: any; take: number; skip: number }) => (args.where.setupDraft.not ? (args.where.id.in ? [] : drafts) : args.where.id.in ? configured : unconfigured).slice(args.skip, args.skip + args.take),
} };
prisma.$transaction = (async (run: (client: typeof tx) => Promise<unknown>, options: { isolationLevel: string }) => {
  assert.equal(options.isolationLevel, "RepeatableRead"); return run(tx);
}) as unknown as typeof prisma.$transaction;
const firstPage = await surveysRepository.listJotformForms({ ...query, page: 1 });
assert.deepEqual(firstPage.forms.map(item => item.id), ["draft-1", "draft-2", "configured-1", "configured-2", "configured-3"]);
const secondPage = await surveysRepository.listJotformForms({ ...query, page: 2 });
assert.deepEqual(secondPage.forms.map(item => item.id), ["unconfigured-1", "unconfigured-2", "unconfigured-3"]);
const onlyDrafts = await surveysRepository.listJotformForms({ ...query, page: 1, registered: "draft" });
assert.deepEqual(onlyDrafts.forms.map(item => item.id), ["draft-1", "draft-2"]);
const onlyRegistered = await surveysRepository.listJotformForms({ ...query, page: 1, registered: "true" });
assert.deepEqual(onlyRegistered.forms.map(item => item.id), configured.map(item => item.id));
const onlyUnregistered = await surveysRepository.listJotformForms({ ...query, page: 1, registered: "false" });
assert.deepEqual(onlyUnregistered.forms.map(item => item.id), [...drafts, ...unconfigured].map(item => item.id));
console.log("✓ jotform-catalog self-check passed");

assert.equal(JotformFormsQuerySchema.safeParse({ labelId: "a" }).success, false);
assert.equal(JotformFormsQuerySchema.safeParse({ accountId, labelId: "a", withoutLabels: "true" }).success, false);
assert.equal(JotformFormsQuerySchema.safeParse({ withoutLabels: "false" }).success, false);
