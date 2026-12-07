import type { CategoryDto } from "@epi/shared";

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\([^)]*\)\s*$/, "").replace(/^\s*(?:ek|ds|cp|se|eb)\s*-\s*/i, "").replace(/\benv\.?\s+/g, "environmental ").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
const aliases = [
  ["physical and ecological systems", "physical ecological systems", "ecological systems"],
  ["environmental issues"],
  ["action strategies", "citizen action strategies"],
  ["environmental sensitivity", "environmental sensitivities"],
  ["attitudes concern", "attitudes and concerns", "attitudes concerns"],
  ["motivation intention to act", "intention to act"],
  ["locus of control"], ["personal responsibility"],
  ["identify and ask", "identify and ask relevant questions"],
  ["design and collect", "design a methology and collect data", "design a methodology and collect data"],
  ["analyzes and interpret", "analyze and interpret data"],
  ["construct explanations"], ["articulate and present", "articulate and present conclusions"],
  ["engage in arguments", "engage in arguments based on evidence"],
  ["ecomanagement", "ecomanagment"],
  ["economic decision", "consumer and economic action"],
  ["convince others", "persuation", "persuasion"],
  ["legal action"], ["perseverance"], ["self awareness"], ["self management", "self managment"],
].map(group => group.map(normalize));

/** Match only a unique catalog entry; unknown or ambiguous labels require review. */
export function matchSubcategory(value: string, categories: CategoryDto[]): CategoryDto[] {
  const key = normalize(value);
  if (!key) return [];
  const active = categories.filter(item => item.isActive && item.subcategory);
  const exact = active.filter(item => normalize(item.subcategory!) === key);
  if (exact.length) return exact;
  const alias = aliases.find(group => group.includes(key));
  return active.filter(item => Boolean(alias?.includes(normalize(item.subcategory!))));
}
