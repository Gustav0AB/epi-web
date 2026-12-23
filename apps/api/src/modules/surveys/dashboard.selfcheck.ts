import assert from "node:assert/strict";
import { prisma } from "../../db/prisma.js";
import { dashboardSummary } from "./course-editions.service.js";

const restore = [prisma.user.findUniqueOrThrow, prisma.site.findMany, prisma.courseEdition.findMany] as const;
const now = new Date(); const year = now.getFullYear() - 1;
const row = (id: string, status: string, date: string, participants: number | null) => ({ id, name: id, school: "School", status, primaryDefinitionId: "definition", expectedParticipants: participants, expectedParticipantsPre: null, expectedParticipantsPost: null, applications: [{ date, moment: "PRE" }, { date, moment: "POST" }], complements: [] });
try {
  (prisma.user.findUniqueOrThrow as unknown) = async () => ({ role: "SYSTEM_ADMIN", organizationId: null, siteIds: [], excludedSurveyDefinitionIds: [] });
  (prisma.site.findMany as unknown) = async () => [{ id: "00000000-0000-4000-8000-000000000001", name: "Belice", programs: [] }, { id: "00000000-0000-4000-8000-000000000002", name: "México", programs: ["Visiting"] }];
  (prisma.courseEdition.findMany as unknown) = async () => [row("one", "REVIEWED", `${year}-01-15`, 10), row("two", "COMPLETED", `${year}-12-10`, null), row("draft", "DRAFT", `${year}-06-05`, 12), row("old", "REVIEWED", `${year-1}-05-01`, 99)];
  const data = await dashboardSummary({ year: String(year) }, "admin");
  assert.equal(data.siteId, "00000000-0000-4000-8000-000000000002");
  assert.equal(data.groups, 2); assert.equal(data.pending, 1); assert.equal(data.participants, 10); assert.equal(data.missingParticipants, 1);
  assert.equal(data.monthly[0]?.groups, 1); assert.equal(data.monthly[11]?.groups, 1);
  assert.equal(data.satisfaction.value, null); assert.equal(data.recommendation.value, null);
  await assert.rejects(() => dashboardSummary({ siteId: "00000000-0000-4000-8000-000000000099" }, "admin"), /alcance/);
  console.log("dashboard calendar, site scope, participants and empty CQS verified");
} finally {
  (prisma.user.findUniqueOrThrow as unknown) = restore[0];
  (prisma.site.findMany as unknown) = restore[1];
  (prisma.courseEdition.findMany as unknown) = restore[2];
  await prisma.$disconnect();
}
