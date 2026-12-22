import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const root=process.cwd();const require=createRequire(root+'/package.json');const {PrismaClient}=require('@prisma/client');assert.equal(process.env.NODE_ENV,'test');assert.match(new URL(process.env.DATABASE_URL).pathname,/^\/epi_codex_tmp_\d+$/);const db=new PrismaClient();
const {processSubmission}=await import(root+'/apps/api/dist/modules/surveys/surveys.service.js');
const {groupMigratedCourseResponse,courseResults}=await import(root+'/apps/api/dist/modules/surveys/course-editions.service.js');
const {groupMigratedCqsResponse}=await import(root+'/apps/api/dist/modules/surveys/cqs-auto-link.js');
const {buildCourseReportPreview}=await import(root+'/packages/shared/dist/index.js');
try {
 const admin=await db.user.create({data:{username:'activity-admin',name:'Admin',email:'activity@test.invalid',password:'unused',role:'SYSTEM_ADMIN'}});
 const org=await db.organization.create({data:{name:'Activity test'}});const site=await db.site.create({data:{name:'Activity site',organizationId:org.id}});
 const learning=await db.surveyDefinition.create({data:{siteId:site.id,jotformFormId:'activity-learning',instrumentKind:'LEARNING',configurationVersion:4,programName:'Local',activityName:'Nombre antiguo',questions:{create:[{externalId:'school',text:'School',type:'OPEN_TEXT',role:'SCHOOL_GROUP'},{externalId:'activity',text:'Activity',type:'OPEN_TEXT',role:'ACTIVITY'},{externalId:'moment',text:'Moment',type:'ONE_ANSWER',role:'MOMENT',options:['Pre','Post'],momentMappings:[{value:'Pre',moment:'PRE'},{value:'Post',moment:'POST'}]}]}}});
 async function learningSubmission(id,activity,moment) {
  const payload={formID:learning.jotformFormId,submissionID:id,created_at:'2026-11-22 12:00:00',answers:[{questionId:'school',value:'11/22/2026 - Escuela Dinámica'},{questionId:'activity',value:activity},{questionId:'moment',value:moment}]};
  const row=await db.submission.create({data:{jotformSubmissionId:id,surveyDefinitionId:learning.id,rawJsonData:payload}});
  await processSubmission(row.id);await db.$transaction(tx=>groupMigratedCourseResponse(tx,learning.id,id));return db.submission.findUniqueOrThrow({where:{id:row.id},include:{courseMembership:{include:{application:true}}}});
 }
 const a=await learningSubmission('activity-a','Arrecife','Pre');const b=await learningSubmission('activity-b','Arrecife','Post');const other=await learningSubmission('activity-other','Bosque','Pre');
 assert.equal(a.rawJsonData.activityContext.activity,'Arrecife');assert.equal(a.courseMembership.application.courseId,b.courseMembership.application.courseId);assert.notEqual(a.courseMembership.application.courseId,other.courseMembership.application.courseId);
 const result=await courseResults(a.courseMembership.application.courseId,{},admin.id);assert.equal(result.activity,'Arrecife');assert.match(buildCourseReportPreview(result,{templateKey:'course-impacts-general',textContent:{}}).template.title,/^Arrecife/);
 const cqs=await db.surveyDefinition.create({data:{siteId:site.id,jotformFormId:'activity-quality',instrumentKind:'CQS',configurationVersion:4,programName:'Local',activityName:'Nombre antiguo',cqsMapping:{groupQuestion:'school',activityQuestion:'activity',participantTypeQuestion:'',instructors:[],courseQuestions:['sat']},questions:{create:[{externalId:'school',text:'School',type:'OPEN_TEXT',role:'INFORMATIONAL'},{externalId:'activity',text:'Activity',type:'OPEN_TEXT',role:'INFORMATIONAL'},{externalId:'sat',text:'Satisfaction',type:'ONE_ANSWER',role:'INFORMATIONAL',options:['1','2']}]}}});
 const raw={formID:cqs.jotformFormId,submissionID:'quality-activity',created_at:'2026-11-22 12:00:00',answers:[{questionId:'school',value:'11/22/2026 - Escuela Dinámica'},{questionId:'activity',value:'Arrecife'},{questionId:'sat',value:'2'}]};
 const q=await db.submission.create({data:{jotformSubmissionId:raw.submissionID,surveyDefinitionId:cqs.id,rawJsonData:raw}});await processSubmission(q.id);
 assert.equal(await db.$transaction(tx=>groupMigratedCqsResponse(tx,cqs.id,raw.submissionID)),'linked');
 const linked=await db.submission.findUniqueOrThrow({where:{id:q.id},include:{courseMembership:{include:{application:true}}}});assert.equal(linked.rawJsonData.activityContext.activity,'Arrecife');assert.equal(linked.courseMembership.application.courseId,a.courseMembership.application.courseId);
 console.log('Actividad de respuestas agrupa cursos distintos, vincula CQS y alimenta el título del reporte.');
}finally{await db.$disconnect()}
