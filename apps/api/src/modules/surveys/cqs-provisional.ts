/** Proposal only: require the complete option vocabulary to be recognizable. */
export function cqsProvisional(use: string, options: { value: string; count: number }[], configured?: { favorableOptions?: string[] | undefined; excludedOptions?: string[] | undefined }) {
  if (!["overall_satisfaction", "activity_satisfaction", "recommendation", "instructor_satisfaction"].includes(use) || !options.length) return null;
  if (use === "activity_satisfaction" || use === "recommendation" || (use === "overall_satisfaction" && configured?.favorableOptions !== undefined)) {
    const favorable = configured?.favorableOptions ?? [], excluded = configured?.excludedOptions ?? [];
    const available = new Set(options.map(option => option.value));
    if (!favorable.length || new Set(favorable).size !== favorable.length || new Set(excluded).size !== excluded.length || favorable.some(value => excluded.includes(value)) || [...favorable, ...excluded].some(value => !available.has(value)) || available.size !== options.length || options.some(option => !Number.isSafeInteger(option.count) || option.count < 0)) return null;
    const total = options.reduce((sum, option) => sum + (excluded.includes(option.value) ? 0 : option.count), 0);
    const positive = options.reduce((sum, option) => sum + (favorable.includes(option.value) ? option.count : 0), 0);
    const rule = `Favorables: ${JSON.stringify([...favorable].sort())}; excluidas: ${JSON.stringify([...excluded].sort())}`;
    return { favorable: positive, total, percentage: total ? positive / total * 100 : null, rule, provisional: true as const };
  }
  const normalize = (text: string) => text.normalize("NFKC").trim().toLocaleLowerCase("und");
  const labels = options.map(option => normalize(option.value));
  const valid = options.every(option => Number.isSafeInteger(option.count) && option.count >= 0) && new Set(labels).size === labels.length;
  if (!valid) return null;
  let positive: string[] = [];
  let rule = "";
  if (labels.includes("4") && labels.includes("5") && labels.every(value => ["1", "2", "3", "4", "5"].includes(value))) {
    positive = ["4", "5"]; rule = "Respuestas 4 o 5 / respuestas válidas × 100";
  } else if (use === "instructor_satisfaction" && ["needs improvement", "below average", "good", "above average", "exceeds expectations"].every(value => labels.includes(value)) && labels.every(value => ["needs improvement", "below average", "good", "above average", "exceeds expectations"].includes(value))) {
    positive = ["above average", "exceeds expectations"]; rule = "Above Average o Exceeds Expectations / respuestas válidas × 100";
  } else {
    const recognized = ["excellent", "above average", "average", "below average", "poor", "excelente", "por encima del promedio", "promedio", "por debajo del promedio", "deficiente"];
    if (!labels.every(value => recognized.includes(value)) || !labels.some(value => ["excellent", "excelente"].includes(value)) || !labels.some(value => ["average", "promedio"].includes(value))) return null;
    positive = ["excellent", "excelente", "above average", "por encima del promedio"]; rule = "Excelente o superior al promedio / respuestas válidas × 100";
  }
  const total = options.reduce((sum, item) => sum + item.count, 0);
  const favorable = options.reduce((sum, item) => sum + (positive.includes(normalize(item.value)) ? item.count : 0), 0);
  return { favorable, total, percentage: total ? favorable / total * 100 : null, rule, provisional: true as const };
}
