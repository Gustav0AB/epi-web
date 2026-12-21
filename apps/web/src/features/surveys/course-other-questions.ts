import { courseResultCategories, selectCourseResultCategories, type CourseQuestionObservation, type CourseResultsDto } from "@epi/shared";

export function classifyCourseQuestions(observations: CourseQuestionObservation[]) {
  const categoryMoments = new Map<string, { pre: number; post: number }>();
  for (const item of observations) if (item.category && item.role === "SCORED") {
    const current = categoryMoments.get(item.category) ?? { pre: 0, post: 0 };
    current.pre += item.pre; current.post += item.post;
    categoryMoments.set(item.category, current);
  }
  const hiddenCategories = new Set([...categoryMoments].filter(([category, counts]) => category.trim().toLowerCase() === "other" || (counts.pre === 0 || counts.post === 0)).map(([category]) => category));
  const otherQuestions = observations.filter(item => item.role === "INFORMATIONAL" || item.type === "OPEN_TEXT" || item.category?.trim().toLowerCase() === "other" || (hiddenCategories.has(item.category ?? "") && (item.pre > 0 || item.post > 0)) || (item.pre > 0) !== (item.post > 0));
  return { hiddenCategories, otherQuestions };
}

export function comparableCourseResults(result: CourseResultsDto, hiddenCategories: Set<string>) {
  const comparable = courseResultCategories(result).filter(category => !hiddenCategories.has(category));
  if (!comparable.length) return null;
  return selectCourseResultCategories(result, comparable);
}

/** One selection for the visible controls, confirmation and saved report draft. */
export function visibleCourseCategorySelection(available: string[], included: string[], hidden: Set<string>) {
  const visible = available.filter(category => !hidden.has(category));
  return { visible, included: visible.filter(category => included.includes(category)), excluded: visible.filter(category => !included.includes(category)) };
}
