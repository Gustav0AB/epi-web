import { z } from "zod";
import { AnalysisWeightsSchema } from "@epi/shared";
import { prisma } from "../../db/prisma.js";
import { allowedSiteIds } from "../../shared/site-scope.js";
import { scopeToDefinitionWhere } from "./surveys.repository.js";
import { courseResultBases, courseResultsAnswers } from "./course-results.js";
import { aggregateCourseQuestions } from "./course-aggregation.js";

const inputSchema = z.object({ siteId: z.string().uuid(), learningId: z.string().uuid(), followupId: z.string().uuid(), courseFrom: z.string().date(), courseTo: z.string().date(), eventFrom: z.string().date(), eventTo: z.string().date() }).strict().refine(v => v.courseFrom <= v.courseTo && v.eventFrom <= v.eventTo, "Revisa los rangos de fechas");
const key = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("und");
export async function followupCohort(input: unknown, userId: string) {
  const data = inputSchema.parse(input);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const siteIds = await allowedSiteIds({ role: user.role.toLowerCase(), organizationId: user.organizationId, siteIds: user.siteIds });
  const scope = scopeToDefinitionWhere({ siteIds, excludedSurveyDefinitionIds: user.excludedSurveyDefinitionIds }) ?? {};
  const definitions = await prisma.surveyDefinition.findMany({ where: { AND: [scope, { id: { in: [data.learningId, data.followupId] }, siteId: data.siteId }] }, include: { questions: { include: { weight: { select: { factor: true } } } } } });
  const learning = definitions.find(d => d.id === data.learningId && d.instrumentKind === "LEARNING");
  const followup = definitions.find(d => d.id === data.followupId && d.instrumentKind === "FOLLOW_UP");
  if (!learning || !followup) throw Object.assign(new Error("Instrumentos no disponibles en el sitio autorizado."), { statusCode: 404 });
  const [courseRows, followRows] = await Promise.all([
    prisma.submission.findMany({ where: { surveyDefinitionId: learning.id, reviewExcluded: false, isDuplicate: false, surveyMoment: { in: ["PRE", "POST"] }, courseMembership: { application: { definitionId: learning.id, date: { gte: data.courseFrom, lte: data.courseTo }, course: { status: { in: ["REVIEWED", "COMPLETED"] }, primaryDefinitionId: learning.id, siteId: data.siteId } } } }, select: { id: true, rawJsonData: true, surveyMoment: true, contextRevision: true, courseMembership: { select: { contextRevision: true, application: { select: { courseId: true } } } } } }),
    prisma.submission.findMany({ where: { surveyDefinitionId: followup.id, reviewExcluded: false, isDuplicate: false, surveyMoment: "POST_POST", receivedAt: { gte: new Date(`${data.eventFrom}T00:00:00.000Z`), lt: new Date(Date.parse(`${data.eventTo}T00:00:00.000Z`) + 86400000) } }, select: { rawJsonData: true } }),
  ]);
  const validCourse = courseRows.filter(row => row.courseMembership?.contextRevision === row.contextRevision && courseResultsAnswers(row.rawJsonData, learning));
  const validFollow = followRows.filter(row => courseResultsAnswers(row.rawJsonData, followup));
  const pairs = (questions: typeof learning.questions) => questions.flatMap(q => { const c = q.classification as { category?: unknown; subcategory?: unknown } | null; return q.role === "SCORED" && typeof c?.category === "string" && c.category.trim() && typeof c.subcategory === "string" && c.subcategory.trim() ? [{ category: c.category.trim(), subcategory: c.subcategory.trim() }] : []; });
  const known = new Set(pairs(learning.questions).map(item => JSON.stringify([key(item.category), key(item.subcategory)])));
  const matches = [...new Map(pairs(followup.questions).filter(item => known.has(JSON.stringify([key(item.category), key(item.subcategory)]))).map(item => [JSON.stringify([key(item.category), key(item.subcategory)]), item])).values()];
  const sourceBases = courseResultBases(validCourse.map(row => ({ definition: learning, rawJsonData: row.rawJsonData, moment: row.surveyMoment, excluded: false, contextPending: false })), [learning]);
  const adapted = { ...followup, instrumentKind: "LEARNING" };
  const followBases = courseResultBases(validFollow.map(row => ({ definition: adapted, rawJsonData: row.rawJsonData, moment: "POST", excluded: false, contextPending: false })), [adapted]);
  const sourceAggregates = aggregateCourseQuestions(sourceBases.questions, [learning]);
  const followAggregates = aggregateCourseQuestions(followBases.questions, [adapted]);
  const pairKey = (category: string | null, subcategory: string | null) => JSON.stringify([key(category ?? ""), key(subcategory ?? "")]);
  const comparisons = matches.map(item => {
    const k = pairKey(item.category, item.subcategory);
    const sourceQuestions = sourceBases.questions.filter(q => pairKey(q.category, q.subcategory) === k);
    const followQuestions = followBases.questions.filter(q => pairKey(q.category, q.subcategory) === k);
    // Identical question text and option scores are required before comparing scores.
    const signature = (q: typeof sourceQuestions[number]) => JSON.stringify([key(q.text), q.rule, q.maximum, q.options.map(option => [key(option.value), option.score]).sort()]);
    const a = sourceQuestions.map(signature).sort(), b = followQuestions.map(signature).sort();
    const duplicate = (values: string[]) => new Set(values).size !== values.length;
    const incompatible = !a.length || a.length !== b.length || duplicate(a) || duplicate(b) || a.some((value, i) => value !== b[i]) || [...sourceQuestions, ...followQuestions].some(q => !q.configurationReady);
    const before = sourceAggregates.find(row => row.level === "subcategory" && pairKey(row.category, row.subcategory) === k);
    const after = followAggregates.find(row => row.level === "subcategory" && pairKey(row.category, row.subcategory) === k);
    const preBase = sourceBases.groups.find(row => pairKey(row.category, row.subcategory) === k)?.pre;
    const postBase = sourceBases.groups.find(row => pairKey(row.category, row.subcategory) === k)?.post;
    const followBase = followBases.groups.find(row => pairKey(row.category, row.subcategory) === k)?.post;
    return { ...item, pre: incompatible ? null : before?.pre ?? null, post: incompatible ? null : before?.post ?? null, followup: incompatible ? null : after?.post ?? null,
      preN: (preBase?.complete ?? 0) + (preBase?.incomplete ?? 0), postN: (postBase?.complete ?? 0) + (postBase?.incomplete ?? 0), followupN: (followBase?.complete ?? 0) + (followBase?.incomplete ?? 0),
      issue: incompatible ? "Revisa las preguntas y reglas de puntuación; no se encontró una correspondencia inequívoca." : before?.issue ?? after?.issue ?? null };
  });
  const weights = (definition: typeof learning, category: string) => {
    const parsed = AnalysisWeightsSchema.safeParse(definition.analysisWeights);
    if (!parsed.success) return null;
    const found = parsed.data.find(item => item.analysisType === "pre_post");
    const items = found?.subcategoryWeights.filter(item => key(item.category) === key(category)) ?? [];
    return items.map(item => ({ name: key(item.subcategory), weight: item.weight })).sort((a, b) => a.name.localeCompare(b.name));
  };
  const categories = [...new Map(comparisons.map(item => [key(item.category), item.category])).values()].map(category => {
    const common = comparisons.filter(item => key(item.category) === key(category));
    const sourceNames = [...new Set(pairs(learning.questions).filter(item => key(item.category) === key(category)).map(item => key(item.subcategory)))].sort();
    const followNames = [...new Set(pairs(followup.questions).filter(item => key(item.category) === key(category)).map(item => key(item.subcategory)))].sort();
    const commonNames = common.map(item => key(item.subcategory)).sort();
    const sourceWeights = weights(learning, category), followWeights = weights(followup, category);
    const complete = JSON.stringify(sourceNames) === JSON.stringify(commonNames) && JSON.stringify(followNames) === JSON.stringify(commonNames);
    const compatible = complete && sourceWeights && followWeights && JSON.stringify(sourceWeights) === JSON.stringify(followWeights) && common.every(item => !item.issue);
    const source = sourceAggregates.find(row => row.level === "category" && key(row.category ?? "") === key(category));
    const target = followAggregates.find(row => row.level === "category" && key(row.category ?? "") === key(category));
    const issue = !complete ? "La categoría contiene subcategorías que no se comparten; el agregado no está disponible." : !compatible ? "Revisa las preguntas y ponderaciones de ambos instrumentos." : source?.issue ?? target?.issue ?? null;
    return { category, pre: issue ? null : source?.pre ?? null, post: issue ? null : source?.post ?? null, followup: issue ? null : target?.post ?? null, issue };
  });
  return { courses: new Set(validCourse.map(row => row.courseMembership!.application.courseId)).size, pre: validCourse.filter(row => row.surveyMoment === "PRE").length, post: validCourse.filter(row => row.surveyMoment === "POST").length, followup: validFollow.length, excludedForReview: courseRows.length - validCourse.length + followRows.length - validFollow.length, matches, comparisons, categories };
}
