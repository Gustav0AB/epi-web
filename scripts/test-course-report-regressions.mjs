import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const root=process.cwd();
const require=createRequire(root+'/package.json');
const { PrismaClient }=require('@prisma/client');
assert.equal(process.env.NODE_ENV, 'test');
assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/epi_codex_tmp_\d+$/);
const db=new PrismaClient();
const { confirmCourseSelection, reopenPublishedCourse, saveCourseReportDraft, courseResults, publishCourseEdition }=await import(root+'/apps/api/dist/modules/surveys/course-editions.service.js');
try {
 const admin=await db.user.create({data:{username:'test_admin',name:'Admin',email:'admin@test.invalid',password:'unused',role:'SYSTEM_ADMIN'}});
 const org=await db.organization.create({data:{name:'Test'}});
 const site=await db.site.create({data:{name:'Test',organizationId:org.id}});
 const learning=await db.surveyDefinition.create({data:{siteId:site.id,jotformFormId:'learning-test',instrumentKind:'LEARNING',configurationVersion:4,activityName:'Actividad',programName:'Programa'}});
 const quality=await db.surveyDefinition.create({data:{siteId:site.id,jotformFormId:'quality-test',instrumentKind:'CQS',activityName:'Actividad',programName:'Programa'}});
 const course=await db.courseEdition.create({data:{siteId:site.id,primaryDefinitionId:learning.id,name:'Curso',school:'Escuela',activity:'Actividad',createdBy:'system'}});
 await db.courseComplement.create({data:{courseId:course.id,definitionId:quality.id,createdBy:'system'}});
 const submitted=[];
 for(const [i,definition,moment] of [[1,learning,'PRE'],[2,learning,'POST'],[3,quality,'CQS']]) {
  const row=await db.submission.create({data:{jotformSubmissionId:`test-${i}`,surveyDefinitionId:definition.id,surveyMoment:moment,reviewSchool:'Escuela',reviewDate:'2026-11-22',reviewActivity:'Actividad',rawJsonData:{answers:[]}}});
  const app=await db.courseApplication.create({data:{courseId:course.id,definitionId:definition.id,contextKey:`test-${i}`,date:'2026-11-22',moment}});
  await db.courseMembership.create({data:{submissionId:row.id,applicationId:app.id,contextRevision:row.contextRevision,createdBy:'system'}}); submitted.push(row);
 }
 const confirmed=await confirmCourseSelection({participants:1,school:'Escuela',responses:submitted.slice(0,2).map(row=>({id:row.id,contextRevision:row.contextRevision}))},admin.id);
 assert.equal(confirmed.courseId,course.id,'Debe conservar el curso que ya contiene CQS');
 assert.equal((await db.courseMembership.findUniqueOrThrow({where:{submissionId:submitted[2].id},include:{application:true}})).application.courseId,course.id);
 const reviewed=await db.courseEdition.findUniqueOrThrow({where:{id:course.id}}); assert.equal(reviewed.status,'REVIEWED');
 const snapshot={schemaVersion:1,component:'learning',result:{},draft:{},document:{template:{},data:{}}};
 const published=await db.courseEditionPublication.create({data:{courseId:course.id,version:1,actorId:admin.id,name:'Curso',school:'Escuela',surveyDefinitionIds:[learning.id],snapshot}});
 await db.courseEdition.update({where:{id:course.id},data:{status:'COMPLETED'}});
 await reopenPublishedCourse(course.id,{expectedRevision:reviewed.revision,expectedVersion:1},admin.id);
 const reopened=await db.courseEdition.findUniqueOrThrow({where:{id:course.id}}); assert.equal(reopened.status,'REVIEWED'); assert.equal(reopened.revision,reviewed.revision+1);
 assert.deepEqual((await db.courseEditionPublication.findUniqueOrThrow({where:{id:published.id}})).snapshot,snapshot);
 await assert.rejects(()=>reopenPublishedCourse(course.id,{expectedRevision:reviewed.revision,expectedVersion:1},admin.id),{statusCode:409});

 const learning2=await db.surveyDefinition.create({data:{siteId:site.id,jotformFormId:'scored-test',instrumentKind:'LEARNING',configurationVersion:4,activityName:'Actividad',programName:'Programa',analysisWeights:[{analysisType:'pre_post',standardDeviation:'sample',categoryWeights:[{category:'Learning',weight:100}],subcategoryWeights:[{category:'Learning',subcategory:'Knowledge',weight:100}]}],questions:{create:[{externalId:'scale',text:'Escala',type:'LIKERT',role:'SCORED',options:['Alto','Bajo'],classification:{category:'Learning',subcategory:'Knowledge'},analysisParticipation:[{analysisType:'pre_post',enabled:true},{analysisType:'pre_post_post',enabled:false}],analysisScoring:[{analysisType:'pre_post',maxScore:10,correctAnswer:null,scoringMode:'ordered_scale',inverse:false,scaleOptions:['Alto','Bajo'],responsePolicy:{blank:'exclude',invalid:'review'}}]}]}}});
 const quality2=await db.surveyDefinition.create({data:{siteId:site.id,jotformFormId:'quality-publish',instrumentKind:'CQS',activityName:'Actividad',programName:'Programa',cqsMapping:{groupQuestion:'group',participantTypeQuestion:'',instructors:[],courseQuestions:['sat','rec','activity'],reportUses:[{questionId:'sat',use:'overall_satisfaction'},{questionId:'rec',use:'recommendation'},{questionId:'activity',use:'activity_satisfaction'}]},questions:{create:[{externalId:'group',text:'Group',type:'OPEN_TEXT',role:'INFORMATIONAL'},{externalId:'sat',text:'Satisfaction',type:'ONE_ANSWER',role:'INFORMATIONAL',options:['1','2','3','4','5']},{externalId:'rec',text:'Recommend',type:'ONE_ANSWER',role:'INFORMATIONAL',options:['Yes','No']},{externalId:'activity',text:'Activity',type:'ONE_ANSWER',role:'INFORMATIONAL',options:['1','2','3','4','5']}]}}});
 const c=await db.courseEdition.create({data:{siteId:site.id,primaryDefinitionId:learning2.id,name:'Curso con calidad',school:'Escuela',activity:'Actividad',createdBy:admin.id,status:'REVIEWED',expectedParticipants:1,expectedParticipantsPre:1,expectedParticipantsPost:1}});
 await db.courseComplement.create({data:{courseId:c.id,definitionId:quality2.id,createdBy:admin.id}});
 for (const [i,definition,moment,answers] of [[1,learning2,'PRE',[{questionId:'scale',value:'Alto'}]],[2,learning2,'POST',[{questionId:'scale',value:'Bajo'}]],[3,quality2,'CQS',[{questionId:'group',value:'Escuela'},{questionId:'sat',value:'5'},{questionId:'rec',value:'Yes'},{questionId:'activity',value:'4'}]]]) {
  const row=await db.submission.create({data:{jotformSubmissionId:`pub-${i}`,surveyDefinitionId:definition.id,surveyMoment:moment,reviewSchool:'Escuela',reviewDate:'2026-11-22',reviewActivity:'Actividad',rawJsonData:{answers}}});
  const app=await db.courseApplication.create({data:{courseId:c.id,definitionId:definition.id,contextKey:`pub-${i}`,date:'2026-11-22',moment}});
  await db.courseMembership.create({data:{submissionId:row.id,applicationId:app.id,contextRevision:row.contextRevision,createdBy:'system'}});
 }
 let calculated=await courseResults(c.id,{},admin.id);
 await saveCourseReportDraft(c.id,{expectedRevision:calculated.revision,draft:{templateKey:'course-impacts-general',textContent:{}}},admin.id);
 calculated=await courseResults(c.id,{},admin.id);
 const final=await publishCourseEdition(c.id,{expectedRevision:calculated.revision,expectedVersion:0},admin.id,true);
 assert.equal(final.snapshot.document.data.kpis.overallSatisfaction,100); assert.equal(final.snapshot.document.data.kpis.recommendation,100);
 assert.equal(final.snapshot.document.data.series.courseActivitySatisfaction[0].post,100);
 console.log('Publicación conserva satisfacción, recomendación y actividades de CQS.');
 console.log('Revisión conserva CQS; reapertura conserva publicación y rechaza cambios obsoletos.');
} finally {await db.$disconnect()}
