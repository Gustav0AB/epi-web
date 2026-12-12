import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const require=createRequire(root+'/package.json');const {PrismaClient}=require('@prisma/client');
const {followupCohort}=await import(pathToFileURL(root+'/apps/api/dist/modules/surveys/followup-cohort.js').href);
assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/epi_followtest_\d+$/);
const p=new PrismaClient();
try {
 const org=await p.organization.create({data:{name:'Test'}}), other=await p.organization.create({data:{name:'Other'}});
 const site=await p.site.create({data:{name:'CR',organizationId:org.id}}), foreign=await p.site.create({data:{name:'Other',organizationId:other.id}});
 const user=await p.user.create({data:{name:'Admin',username:'test',email:'test@example.invalid',password:'unused',role:'ORG_ADMIN',organizationId:org.id,siteIds:[site.id]}});
 const questions={create:[{externalId:'q',text:'Question',type:'ONE_ANSWER',role:'SCORED',options:['x','y'],classification:{category:'Knowledge',subcategory:'Ecology'},analysisParticipation:[{analysisType:'pre_post',enabled:true},{analysisType:'pre_post_post',enabled:false}],analysisScoring:[{analysisType:'pre_post',scoringMode:'standard',maxScore:2,correctAnswer:'x',responsePolicy:{blank:'exclude',invalid:'review'}}]}]};
 const weights=[{analysisType:'pre_post',categoryWeights:[{category:'Knowledge',weight:100}],subcategoryWeights:[{category:'Knowledge',subcategory:'Ecology',weight:100}]}];
 const learn=await p.surveyDefinition.create({data:{siteId:site.id,jotformFormId:'learning',instrumentKind:'LEARNING',configurationVersion:4,analysisWeights:weights,questions}}), follow=await p.surveyDefinition.create({data:{siteId:site.id,jotformFormId:'followup',instrumentKind:'FOLLOW_UP',configurationVersion:4,analysisWeights:weights,questions}});
 const course=await p.courseEdition.create({data:{siteId:site.id,primaryDefinitionId:learn.id,name:'Course',school:'School',activity:'Activity',status:'REVIEWED',createdBy:user.id}});
 const app=await p.courseApplication.create({data:{courseId:course.id,definitionId:learn.id,contextKey:'pre',date:'2026-05-01',moment:'PRE'}});
 const pre=await p.submission.create({data:{jotformSubmissionId:'pre',surveyDefinitionId:learn.id,surveyMoment:'PRE',rawJsonData:{answers:[{questionId:'q',value:'x'}]}}});
 await p.courseMembership.create({data:{submissionId:pre.id,applicationId:app.id,contextRevision:0,createdBy:user.id}});
 await p.submission.create({data:{jotformSubmissionId:'postpost',surveyDefinitionId:follow.id,surveyMoment:'POST_POST',receivedAt:new Date('2026-11-01T12:00:00Z'),rawJsonData:{answers:[{questionId:'q',value:'x'}]}}});
 const input={siteId:site.id,learningId:learn.id,followupId:follow.id,courseFrom:'2026-01-01',courseTo:'2026-12-31',eventFrom:'2026-11-01',eventTo:'2026-11-01'};
 const result=await followupCohort(input,user.id); assert.equal(result.pre,1);assert.equal(result.followup,1);assert.equal(result.courses,1);assert.deepEqual(result.matches,[{category:'Knowledge',subcategory:'Ecology'}]); assert.equal(result.comparisons[0].pre,100); assert.equal(result.comparisons[0].followup,100); assert.equal(result.comparisons[0].preN,1); assert.equal(result.comparisons[0].issue,null); assert.equal(result.categories[0].pre,100); assert.equal(result.categories[0].followup,100); assert.equal(result.categories[0].issue,null);
 await p.question.create({data:{surveyDefinitionId:learn.id,externalId:'other',text:'Other',type:'ONE_ANSWER',role:'SCORED',classification:{category:'Knowledge',subcategory:'Extra'}}}); const partial=await followupCohort(input,user.id);assert.equal(partial.categories[0].pre,null);assert.match(partial.categories[0].issue,/no se comparten/);
 await p.question.updateMany({where:{surveyDefinitionId:follow.id},data:{text:'Different question'}}); const mismatch=await followupCohort(input,user.id); assert.equal(mismatch.comparisons[0].pre,null);assert.match(mismatch.comparisons[0].issue,/inequívoca/);
 assert.equal((await followupCohort({...input,eventFrom:'2026-11-02',eventTo:'2026-11-02'},user.id)).followup,0);
 await assert.rejects(()=>followupCohort({...input,siteId:foreign.id},user.id),{statusCode:404});
 console.log('Seguimiento: bases, fechas, correspondencias y aislamiento verificados');
} finally {await p.$disconnect();}
