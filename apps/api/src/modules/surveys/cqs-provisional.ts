/** Proposal only: require the complete option vocabulary to be recognizable. */
export function cqsProvisional(use: string, options: { value: string; count: number }[]) {
  if (!["overall_satisfaction", "activity_satisfaction", "recommendation", "instructor_satisfaction"].includes(use) || !options.length) return null;
  const normalize = (text: string) => text.normalize("NFKC").trim().toLocaleLowerCase("und");
  const labels = options.map(option => normalize(option.value));
  const valid = options.every(option => Number.isSafeInteger(option.count) && option.count >= 0) && new Set(labels).size === labels.length;
  if (!valid) return null;
  let positive: string[] = [];
  let rule = "";
  if (use === "recommendation") {
    const recognized = ["yes", "sí", "si", "no", "maybe", "tal vez", "quizás", "quizas"];
    if (!labels.every(value => recognized.includes(value)) || !labels.some(value => ["yes", "sí", "si"].includes(value)) || !labels.includes("no")) return null;
    positive = ["yes", "sí", "si"]; rule = "Respuestas Sí / (Sí + No) × 100";
  } else if (labels.includes("4") && labels.includes("5") && labels.every(value => ["1", "2", "3", "4", "5"].includes(value))) {
    positive = ["4", "5"]; rule = "Respuestas 4 o 5 / respuestas válidas × 100";
  } else if (use === "instructor_satisfaction" && ["needs improvement", "below average", "good", "above average", "exceeds expectations"].every(value => labels.includes(value)) && labels.every(value => ["needs improvement", "below average", "good", "above average", "exceeds expectations"].includes(value))) {
    positive = ["above average", "exceeds expectations"]; rule = "Above Average o Exceeds Expectations / respuestas válidas × 100";
  } else {
    const recognized = ["excellent", "above average", "average", "below average", "poor", "excelente", "por encima del promedio", "promedio", "por debajo del promedio", "deficiente", ...(use === "activity_satisfaction" ? ["n/a"] : [])];
    if (!labels.every(value => recognized.includes(value)) || !labels.some(value => ["excellent", "excelente"].includes(value)) || !labels.some(value => ["average", "promedio"].includes(value))) return null;
    positive = ["excellent", "excelente", "above average", "por encima del promedio"]; rule = "Excelente o superior al promedio / respuestas válidas × 100";
  }
  const total = options.reduce((sum, item) => sum + ((use === "recommendation" && !["yes", "sí", "si", "no"].includes(normalize(item.value))) || (use === "activity_satisfaction" && normalize(item.value) === "n/a") ? 0 : item.count), 0);
  const favorable = options.reduce((sum, item) => sum + (positive.includes(normalize(item.value)) ? item.count : 0), 0);
  return { favorable, total, percentage: total ? favorable / total * 100 : null, rule, provisional: true as const };
}
