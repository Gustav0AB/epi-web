import { describe, expect, it } from "vitest";
import { matchSubcategory } from "../features/surveys/category-match";
import type { CategoryDto } from "@epi/shared";
const category = (name: string, subcategory: string): CategoryDto => ({ id: subcategory, organizationId: "org", name, subcategory, isActive: true });
const catalog = [category("Knowledge", "Ecological Systems"), category("Knowledge", "Environmental Issues"), category("Behaviors", "Ecomanagment"), category("Scientific Skills", "Analyze and Interpret Data")];
describe("categorías importadas", () => {
  it("reconoce códigos, abreviaturas y equivalencias concretas", () => {
    expect(matchSubcategory("EK - Physical & Ecological Systems", catalog)[0]?.subcategory).toBe("Ecological Systems");
    expect(matchSubcategory("EK - Env. Issues", catalog)[0]?.subcategory).toBe("Environmental Issues");
    expect(matchSubcategory("EB - Ecomanagement", catalog)[0]?.subcategory).toBe("Ecomanagment");
    expect(matchSubcategory("CP - Analyzes and Interpret", catalog)[0]?.subcategory).toBe("Analyze and Interpret Data");
  });
  it("prioriza la coincidencia exacta y usa la equivalencia si no existe una activa", () => {
    const exact = category("Knowledge", "Physical & Ecological Systems");
    expect(matchSubcategory("EK - Physical & Ecological Systems", [...catalog, exact])).toEqual([exact]);
    expect(matchSubcategory("EK - Physical & Ecological Systems", [...catalog, { ...exact, isActive: false }])[0]?.subcategory).toBe("Ecological Systems");
    expect(matchSubcategory("EK - Physical & Ecological Systems", [exact, { ...exact, id: "otra", name: "Otra" }])).toHaveLength(2);
  });
  it("no adivina nombres desconocidos y deja la ambigüedad para revisión", () => {
    expect(matchSubcategory("Community engagement", catalog)).toEqual([]);
    expect(matchSubcategory("EK - Env. Issues", [...catalog, category("Otra", "Environmental Issues")])).toHaveLength(2);
  });
});
