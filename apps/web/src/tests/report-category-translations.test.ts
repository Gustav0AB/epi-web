import { describe, expect, it } from "vitest";
import { reportCategoryLabel, reportSubcategoryLabel } from "../features/reports/lib/category-translations";
import type { CategoryDto } from "@epi/shared";
const row: CategoryDto = { id: "1", organizationId: "org", isActive: true, name: "Knowledge", subcategory: "Action Strategies", nameEs: "Conocimiento", nameEn: "Knowledge", subcategoryEs: "Estrategias de acción", subcategoryEn: "Action Strategies" };
describe("report category translations", () => {
 it("uses configured language without changing identifiers", () => {
  expect(reportCategoryLabel([row], "Knowledge", "es")).toBe("Conocimiento");
  expect(reportSubcategoryLabel([row], "Action Strategies", "es", "Knowledge")).toBe("Estrategias de acción");
  expect(reportSubcategoryLabel([row], "Action Strategies", "en", "Knowledge")).toBe("Action Strategies");
  expect(row.name).toBe("Knowledge");
 });
 it("keeps the original when translations are absent or ambiguous", () => {
  expect(reportCategoryLabel([{ ...row, nameEs: null }], "Knowledge", "es")).toBe("Knowledge");
  expect(reportCategoryLabel([row, { ...row, id: "2", nameEs: "Saber" }], "Knowledge", "es")).toBe("Knowledge");
 });
});
