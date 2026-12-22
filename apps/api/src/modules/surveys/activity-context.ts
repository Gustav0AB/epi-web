export function configuredActivityContext(
  answers: { questionId: string; value: unknown }[],
  questions: { externalId: string; role?: string }[],
  activityQuestion?: string,
) {
  const fields = activityQuestion ? questions.filter(question => question.externalId === activityQuestion) : questions.filter(question => question.role === "ACTIVITY");
  if (!fields.length && !activityQuestion) return undefined;
  const review = { original: null, activity: null, needsReview: true };
  if (fields.length !== 1) return review;
  const matches = answers.filter(answer => answer.questionId === fields[0]!.externalId);
  if (matches.length !== 1) return review;
  const original = matches[0]!.value;
  if (typeof original !== "string") return review;
  const activity = original.trim().replace(/\s+/g, " ");
  return { original, activity: activity || null, needsReview: !activity };
}
