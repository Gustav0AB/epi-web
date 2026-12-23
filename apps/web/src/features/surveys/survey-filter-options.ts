import type { SiteDto, SurveyDefinitionDto } from "@epi/shared";

export function currentYearRange(now = new Date()) {
  const year = now.getFullYear();
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

export function surveyFilterOptions(definitions: SurveyDefinitionDto[], sites: SiteDto[], siteId: string, definitionId: string) {
  const selected = definitions.find((definition) => definition.id === definitionId);
  const current = new Map<string, SurveyDefinitionDto>();
  for (const definition of definitions.filter(item => item.isWeighted && (!siteId || item.siteId === siteId))) {
    const key = JSON.stringify([definition.siteId, definition.jotformFormId]);
    if (!current.has(key) || current.get(key)!.version < definition.version) current.set(key, definition);
  }
  return {
    definitions: [...current.values()],
    sites: sites.filter((site) => !selected || selected.siteId === site.id),
  };
}

/** Course filters retain legacy instruments without a kind and exclude complementary instruments. */
export function courseInstrumentDefinitions(definitions: SurveyDefinitionDto[]) {
  return definitions.filter(definition => definition.instrumentKind !== "CQS" && definition.instrumentKind !== "FOLLOW_UP");
}
