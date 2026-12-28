/** Calculate CQS results from the configured order without changing stored responses. */
export function cqsProvisional(use: string, options: { value: string; count: number }[], configured?: { inverse?: boolean | undefined; favorableOptions?: string[] | undefined; excludedOptions?: string[] | undefined }) {
  if (!["overall_satisfaction", "activity_satisfaction", "recommendation", "instructor_satisfaction"].includes(use) || !options.length) return null;
  if (new Set(options.map(option => option.value)).size !== options.length || options.some(option => !Number.isSafeInteger(option.count) || option.count < 0)) return null;
  let favorable: string[], excluded: string[];
  if (use === "recommendation") {
    favorable = configured?.favorableOptions ?? []; excluded = configured?.excludedOptions ?? [];
    const available = new Set(options.map(option => option.value));
    if (!favorable.length || new Set(favorable).size !== favorable.length || new Set(excluded).size !== excluded.length || favorable.some(value => excluded.includes(value)) || [...favorable, ...excluded].some(value => !available.has(value))) return null;
  } else {
    if (options.length < 2) return null;
    favorable = (configured?.inverse ?? true) ? options.slice(-2).map(option => option.value) : options.slice(0, 2).map(option => option.value);
    excluded = [];
  }
  const total = options.reduce((sum, option) => sum + (excluded.includes(option.value) ? 0 : option.count), 0);
  const positive = options.reduce((sum, option) => sum + (favorable.includes(option.value) ? option.count : 0), 0);
  return { favorable: positive, total, percentage: total ? positive / total * 100 : null, rule: `Favorables: ${JSON.stringify(favorable)}; excluidas: ${JSON.stringify(excluded)}`, provisional: true as const };
}
