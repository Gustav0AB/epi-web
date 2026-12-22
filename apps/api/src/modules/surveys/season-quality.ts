import type { ComplementDistribution, CourseComplementResultsDto } from "@epi/shared";

const normalize = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("und");
/** Aggregate by question and compatible answer vocabulary, weighted by valid responses. */
export function aggregateSeasonQuality(quality: CourseComplementResultsDto[]): CourseComplementResultsDto[] {
  const groups = new Map<string, ComplementDistribution>();
  for (const item of quality) {
    if (item.kind !== "CQS") continue;
    for (const row of item.distributions) {
      const proposal = row.proposal;
      if (!row.reportUse || !["overall_satisfaction", "recommendation", "activity_satisfaction"].includes(row.reportUse) || !proposal || !Number.isSafeInteger(proposal.favorable) || !Number.isSafeInteger(proposal.total) || proposal.favorable < 0 || proposal.total < proposal.favorable) continue;
      const key = JSON.stringify([row.reportUse, normalize(row.text), row.options.map(option => normalize(option.value)).sort(), proposal.rule]);
      const current = groups.get(key);
      if (!current) {
        groups.set(key, { id: key, text: row.text, category: row.category, subcategory: row.subcategory, answered: row.answered, blank: row.blank, invalid: row.invalid, options: row.options.map(option => ({ ...option })), reportUse: row.reportUse, proposal: { ...proposal, percentage: proposal.total ? proposal.favorable / proposal.total * 100 : null } });
      } else {
        current.answered += row.answered; current.blank += row.blank; current.invalid += row.invalid;
        for (const option of row.options) { const target = current.options.find(item => normalize(item.value) === normalize(option.value)); if (target) target.count += option.count; }
        const combined = current.proposal!;
        combined.favorable += proposal.favorable; combined.total += proposal.total;
        combined.percentage = combined.total ? combined.favorable / combined.total * 100 : null;
      }
    }
  }
  if (!groups.size) return [];
  return [{ courseId: "", courseName: "", definitionId: "", instrument: "CQS", version: 0, kind: "CQS", receipts: 0, excluded: 0, contextPending: 0, sourcePending: 0, distributions: [...groups.values()], comparison: [], questions: [], pending: [] }];
}

/** Save only aggregate numeric results needed for future season reports. */
export function snapshotSeasonQuality(quality: CourseComplementResultsDto[]): CourseComplementResultsDto[] {
  return aggregateSeasonQuality(quality);
}
