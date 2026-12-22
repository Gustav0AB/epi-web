export type InstructorQuestion = { id: string; text: string; type: string; version: number; answered: number; counts: Record<string, number>; comments: string[]; proposal: { favorable: number; total: number; percentage: number | null; rule: string } | null };
export type InstructorCourse = { courseId: string; courseName: string; school: string; responses: number; needsReview: number; questions: InstructorQuestion[] };
export type InstructorResults = { instructor: { id: string; name: string }; commentsAvailable: boolean; courses: InstructorCourse[] };

/** Show only courses with usable instructor answers; never combine unlike questions. */
export function instructorCoursesWithData(result: InstructorResults): InstructorCourse[] {
  return result.courses.filter(course => course.responses > 0 && course.questions.some(question => question.answered > 0));
}
export function answerDistribution(question: InstructorQuestion): { option: string; count: number }[] {
  return Object.entries(question.counts).filter(([, count]) => Number.isFinite(count) && count >= 0).map(([option, count]) => ({ option, count }));
}

/** Aggregate only the same configured question, weighted by its valid answers. */
export function instructorComparisons(results: InstructorResults[]) {
  const questions = new Map<string, { text: string; instructors: Map<string, { name: string; favorable: number; total: number }> }>();
  for (const result of results) for (const course of instructorCoursesWithData(result)) for (const question of course.questions) {
    if (!question.proposal || question.proposal.total <= 0) continue;
    const group = questions.get(question.id) ?? { text: question.text, instructors: new Map() };
    const row = group.instructors.get(result.instructor.id) ?? { name: result.instructor.name, favorable: 0, total: 0 };
    row.favorable += question.proposal.favorable;
    row.total += question.proposal.total;
    group.instructors.set(result.instructor.id, row);
    questions.set(question.id, group);
  }
  return [...questions].map(([id, group]) => ({ id, text: group.text, instructors: [...group.instructors.values()].map(row => ({ ...row, percentage: Math.ceil((row.favorable / row.total) * 10000) / 100 })) }));
}
