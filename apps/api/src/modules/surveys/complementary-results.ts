import { cqsProvisional } from "./cqs-provisional.js";
import { CqsMappingSchema, relativeChange, SurveySetupQuestionSchema, type CourseComplementResultsDto, type CourseResultsDto, type ComplementDistribution } from "@epi/shared";
import { courseResultBases, courseResultsAnswers, type ResultsDefinition, type ResultsReceipt } from "./course-results.js";
import { aggregateCourseQuestions } from "./course-aggregation.js";
export type CqsResultCorrection = { questionId: string; scopeKey: string; updatedAt: Date; favorableOptions: unknown; inverse: boolean | null; responseMappings: unknown };
export function complementaryResults(primary: Pick<CourseResultsDto, "aggregates" | "primaryDefinitionId" | "courseId" | "name">, definition: ResultsDefinition, receipts: ResultsReceipt[], showComments = false, corrections: CqsResultCorrection[] = []): CourseComplementResultsDto {
 const adapted = {...definition,instrumentKind:"LEARNING"};
 const bases = courseResultBases(receipts.map(receipt=>({...receipt,definition:adapted,moment:"POST"})),[adapted]);
 const mapping = definition.instrumentKind === "CQS" ? CqsMappingSchema.safeParse((definition as ResultsDefinition & { cqsMapping?: unknown }).cqsMapping) : null;
 const generalIds = mapping?.success ? new Set([...mapping.data.courseQuestions, ...(mapping.data.professionalDevelopmentQuestions ?? [])]) : null;
 const unassignedIds = definition.instrumentKind === "CQS" && mapping?.success && generalIds?.size === 0
  ? new Set(definition.questions.filter(question => question.role === "SCORED" && ![mapping.data.groupQuestion, mapping.data.activityQuestion, mapping.data.participantTypeQuestion, mapping.data.participantNameQuestion, ...mapping.data.instructors.flatMap(item => [item.nameQuestion, ...item.questionIds])].includes(question.externalId)).map(question => question.externalId))
  : new Set<string>();
 const testimonials: NonNullable<CourseComplementResultsDto["testimonials"]> = [];
 const distributions: ComplementDistribution[] = definition.questions.filter(question=>(definition.instrumentKind === "CQS" ? (generalIds?.has(question.externalId) || unassignedIds.has(question.externalId)) : question.role==="SCORED") && (definition.instrumentKind === "CQS" || question.type!=="OPEN_TEXT")).map(question=>{
  const parsed=SurveySetupQuestionSchema.safeParse({...question,weight:undefined});
  return {...(definition.instrumentKind === "CQS" && mapping?.success ? { cqsRole: unassignedIds.has(question.externalId) ? "unassigned" as const : mapping.data.professionalDevelopmentQuestions?.includes(question.externalId) ? "professionalDevelopment" as const : "course" as const } : {}),id:question.id,externalId:question.externalId,...(showComments ? { invalidOptions: [] as { value: string; count: number }[] } : {}),text:question.text,category:parsed.success ? parsed.data.classification?.category ?? null : null,subcategory:parsed.success ? parsed.data.classification?.subcategory ?? null : null,answered:0,blank:0,invalid:0,...(question.type === "OPEN_TEXT" ? { comments: [] as string[], commentsAvailable: showComments } : {}),options:question.options.map(value=>({value,count:0}))};
 });
 for(const receipt of receipts){
  if(receipt.excluded || receipt.contextPending)continue;
  const answers=courseResultsAnswers(receipt.rawJsonData,definition);if(!answers)continue;
  if (showComments && receipt.submissionId && mapping?.success) {
   const nameValues = mapping.data.participantNameQuestion ? answers.get(mapping.data.participantNameQuestion) ?? [] : [];
   const rawName = nameValues.length === 1 ? nameValues[0] : null;
   const name = typeof rawName === "string" ? rawName.trim() || null : rawName && typeof rawName === "object" && !Array.isArray(rawName) ? ["first", "middle", "last"].map(key => (rawName as Record<string, unknown>)[key]).filter((part): part is string => typeof part === "string" && !!part.trim()).map(part => part.trim()).join(" ") || null : null;
   for (const use of mapping.data.reportUses ?? []) {
    if (use.use !== "testimonial") continue;
    const source = definition.questions.find(question => question.externalId === use.questionId && question.type === "OPEN_TEXT");
    const values = source ? answers.get(source.externalId) ?? [] : [];
    if (source && values.length === 1 && typeof values[0] === "string" && values[0].trim()) testimonials.push({ submissionId: receipt.submissionId, questionId: source.externalId, name, text: values[0].trim() });
   }
  }
  for(const row of distributions){
   const source=definition.questions.find(question=>question.id===row.id)!;const values=answers.get(source.externalId) ?? [];
   if(!values.length || values.length===1 && (values[0]===null || typeof values[0]==="string" && !values[0].trim())){row.blank++;continue;}
   const value=values.length===1 && (typeof values[0]==="string" || typeof values[0]==="number" && Number.isFinite(values[0])) ? String(values[0]).trim() : null;
   if (source.type === "OPEN_TEXT") { if (value) { row.answered++; if (showComments) row.comments?.push(value); } else row.invalid++; continue; }
   const applicable = corrections.filter(item => item.questionId === source.externalId).sort((a,b) => a.updatedAt.getTime() - b.updatedAt.getTime() || Number(a.scopeKey !== "*") - Number(b.scopeKey !== "*"));
   const replacements = new Map<string, string>();
   for (const item of applicable) if (item.responseMappings && typeof item.responseMappings === "object" && !Array.isArray(item.responseMappings)) for (const [from, to] of Object.entries(item.responseMappings)) if (typeof to === "string") replacements.set(from, to);
   const corrected = value !== null ? replacements.get(value) ?? value : null;
   const option=corrected===null ? null : row.options.find(option=>option.value===corrected);
   if(option){option.count++;row.answered++;}else { row.invalid++; if (showComments && value) { const existing = row.invalidOptions?.find(item => item.value === value); if (existing) existing.count++; else row.invalidOptions?.push({ value, count: 1 }); } }
  }
 }
 if (definition.instrumentKind === "CQS" && mapping?.success) for (const row of distributions) {
  const source = definition.questions.find(question => question.id === row.id)!;
  const configuration = mapping.data.reportUses?.find(item => item.questionId === source.externalId);
  if (configuration) {
   const applicable = corrections.filter(item => item.questionId === source.externalId).sort((a,b) => a.updatedAt.getTime() - b.updatedAt.getTime() || Number(a.scopeKey !== "*") - Number(b.scopeKey !== "*"));
   const effective = { ...configuration };
   for (const correction of applicable) { if (correction.inverse !== null) effective.inverse = correction.inverse; if (Array.isArray(correction.favorableOptions) && correction.favorableOptions.every(value => typeof value === "string")) effective.favorableOptions = correction.favorableOptions as string[]; }
   row.reportUse = configuration.use; row.proposal = cqsProvisional(configuration.use, row.options, effective);
   row.effectiveInverse = effective.inverse ?? true; if (configuration.use === "recommendation") row.effectiveFavorableOptions = effective.favorableOptions ?? [];
  }
 }
 const main=primary.aggregates.filter(row=>row.definitionId===primary.primaryDefinitionId && row.level!=="index");
 const follow=definition.instrumentKind==="FOLLOW_UP" ? aggregateCourseQuestions(bases.questions,[adapted]).filter(row=>row.level!=="index") : [];
 const keys=[...new Set([...main,...follow].map(row=>JSON.stringify([row.category,row.subcategory])))];
 const comparison=definition.instrumentKind!=="FOLLOW_UP" ? [] : keys.map(key=>{
  const before=main.find(row=>JSON.stringify([row.category,row.subcategory])===key);const after=follow.find(row=>JSON.stringify([row.category,row.subcategory])===key);
  const pre=before?.pre ?? null;const post=before?.post ?? null;const value=after?.post ?? null;const [category,subcategory]=JSON.parse(key) as [string,string|null];
  return {category,subcategory,pre,post,followUp:value,fromPre:relativeChange(pre,value),fromPost:relativeChange(post,value),issue:after?.issue ?? before?.issue ?? (!after ? "Sin evaluación de seguimiento para esta clasificación" : null)};
 });
 return { ...(definition.instrumentKind === "CQS" && showComments ? { testimonials } : {}), courseId:primary.courseId,courseName:primary.name,definitionId:definition.id,instrument:definition.instrumentName || "Instrumento",version:definition.version,kind:definition.instrumentKind as "FOLLOW_UP"|"CQS",receipts:bases.postReceipts,excluded:bases.excludedReceipts,contextPending:bases.contextPendingReceipts,sourcePending:bases.sourcePendingReceipts,comparison,distributions,questions:bases.questions,pending:definition.instrumentKind==="CQS" ? ["Se muestran únicamente respuestas del instrumento de calidad seleccionado."] : ["Comparación por categoría/subcategoría, sin emparejar personas. Se conserva la versión de cada instrumento; no se copian reglas desde el instrumento principal.","Las reglas antiguas de pre_post_post no se convierten automáticamente: revisa la configuración del instrumento complementario si no hay resultados."]};
}
