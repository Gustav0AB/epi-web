import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { prisma } from '../apps/api/dist/db/prisma.js';
import { groupSearch } from '../apps/api/dist/modules/surveys/surveys.service.js';
import { listCourseVersionCandidates, previewCourseVersionUpdates, updateCourseVersion, courseResults, publishedReportFilterOptions, publishedReportAggregate, publishedCourseReport } from '../apps/api/dist/modules/surveys/course-editions.service.js';
assert.equal(process.env.NODE_ENV, 'test');
assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/(?:epi_course_version_test|epi_cvtest_\d+)$/);
try {
 const admin=await prisma.user.create({data:{name:'Test',username:'admin-test',email:'admin@test.invalid',password:'unused',role:'SYSTEM_ADMIN'}});
 const org=await prisma.organization.create({data:{name:'Test'}}); const site=await prisma.site.create({data:{name:'Site',organizationId:org.id}});
 const rule=(inverse)=>[{analysisType:'pre_post',maxScore:5,correctAnswer:null,scoringMode:'ordered_scale',inverse,scaleOptions:['A','B'],responsePolicy:{blank:'exclude',invalid:'review'}}];
 const weights=[{analysisType:'pre_post',categoryWeights:[{category:'Knowledge',weight:100}],subcategoryWeights:[{category:'Knowledge',subcategory:'Group',weight:100}]}];
 const def=(version,inverse)=>prisma.surveyDefinition.create({data:{siteId:site.id,jotformFormId:'fixture',version,type:'LOCAL',instrumentKind:'LEARNING',instrumentName:'Fixture',activityName:'Activity',programName:'Program',configurationVersion:4,analysisWeights:weights,questions:{create:[{externalId:'q',text:'Question',type:'LIKERT',role:'SCORED',options:['A','B'],classification:{category:'Knowledge',subcategory:'Group'},analysisParticipation:[{analysisType:'pre_post',enabled:true},{analysisType:'pre_post_post',enabled:false}],analysisScoring:rule(inverse)}]}}});
 const first=await def(1,false), second=await def(2,true);
 await prisma.question.create({data:{surveyDefinitionId:second.id,externalId:'new',text:'Pregunta añadida',type:'LIKERT',role:'SCORED',options:['A','B'],classification:{category:'Knowledge',subcategory:'Group'},analysisParticipation:[{analysisType:'pre_post',enabled:true},{analysisType:'pre_post_post',enabled:false}],analysisScoring:rule(true)}});

 const course=await prisma.courseEdition.create({data:{siteId:site.id,primaryDefinitionId:first.id,name:'Course',school:'School',activity:'Activity',createdBy:admin.id,status:'REVIEWED'}});
 for(const [moment,value] of [['PRE','A'],['POST','B']]) {const key=createHash('sha256').update(JSON.stringify([first.id,'2026-01-01',moment])).digest('hex');const app=await prisma.courseApplication.create({data:{courseId:course.id,definitionId:first.id,date:'2026-01-01',moment,contextKey:key}});const sub=await prisma.submission.create({data:{surveyDefinitionId:first.id,jotformSubmissionId:'fixture-'+moment,surveyMoment:moment,reviewSchool:'School',reviewDate:'2026-01-01',reviewActivity:'Activity',rawJsonData:{formID:'fixture',submissionID:'fixture-'+moment,surveyMoment:moment,answers:[{questionId:'q',value}]} }});await prisma.courseMembership.create({data:{submissionId:sub.id,applicationId:app.id,contextRevision:sub.contextRevision,createdBy:admin.id}});}
 const exact = await groupSearch({ surveyDefinitionId: second.id }, admin.id);
 assert.ok(!exact.rows.some(row => row.courseId === course.id));
 const allVersions = await groupSearch({ surveyDefinitionId: second.id, allInstrumentVersions: "true" }, admin.id);
 assert.ok(allVersions.rows.some(row => row.courseId === course.id), "Filtering the current version includes historical course versions");
 const list=await listCourseVersionCandidates('fixture',admin.id);assert.equal(list.courses.length,1);
 const before=await previewCourseVersionUpdates('fixture',{targetDefinitionId:second.id,courseIds:[course.id]},admin.id);const item=before.previews[0];assert.equal(item.compatible,true,JSON.stringify(item.reasons));assert.equal(item.responses,2);assert.equal(item.added.length,1);assert.equal(item.added[0].withoutAnswers,2);assert.equal(item.before.find(r=>r.level==='index').pre,100);assert.equal(item.after.find(r=>r.level==='index').pre,50);
 const originals=await prisma.submission.findMany({where:{courseMembership:{application:{courseId:course.id}}},select:{jotformSubmissionId:true,rawJsonData:true},orderBy:{jotformSubmissionId:'asc'}});
 const payload={targetDefinitionId:second.id,expectedRevision:item.revision,previewHash:item.previewHash,reason:'Corrección validada'};
 await assert.rejects(()=>updateCourseVersion(course.id,{...payload,previewHash:'0'.repeat(64)},admin.id));
 assert.equal((await prisma.courseEdition.findUniqueOrThrow({where:{id:course.id}})).primaryDefinitionId,first.id);
 const concurrent=await Promise.allSettled([updateCourseVersion(course.id,payload,admin.id),updateCourseVersion(course.id,payload,admin.id)]);
 assert.equal(concurrent.filter(item=>item.status==='fulfilled').length,1); assert.equal(concurrent.filter(item=>item.status==='rejected').length,1);
 const result=concurrent.find(item=>item.status==='fulfilled').value;assert.equal(result.responses,2);
 assert.equal((await prisma.courseEdition.findUniqueOrThrow({where:{id:course.id}})).primaryDefinitionId,second.id);
 const responses=await prisma.submission.findMany({where:{courseMembership:{application:{courseId:course.id}}},include:{courseMembership:{include:{application:true}},answers:true}});assert.equal(responses.length,2);assert.ok(responses.every(r=>r.surveyDefinitionId===second.id&&r.courseMembership.application.definitionId===second.id&&r.answers.length===1));
 const rawAfter=await prisma.submission.findMany({where:{courseMembership:{application:{courseId:course.id}}},select:{jotformSubmissionId:true,rawJsonData:true},orderBy:{jotformSubmissionId:'asc'}});assert.deepEqual(rawAfter,originals);
 const recalculated=await courseResults(course.id,{},admin.id);const actual=recalculated.aggregates.find(row=>row.level==='index');const expected=item.after.find(row=>row.level==='index');assert.equal(actual.pre,expected.pre);assert.equal(actual.post,expected.post);const missing=recalculated.questions.find(question=>question.text==='Pregunta añadida');assert.equal(missing.pre.valid,0);assert.equal(missing.pre.blank,1);assert.equal(missing.post.blank,1);
 assert.equal(await prisma.auditLog.count({where:{action:'COURSE_VERSION_UPDATE',targetId:course.id}}),1);
 await assert.rejects(()=>updateCourseVersion(course.id,payload,admin.id));

 const publishedCourse=await prisma.courseEdition.create({data:{siteId:site.id,primaryDefinitionId:first.id,name:'Publicado',school:'School',activity:'Activity',createdBy:admin.id,status:'REVIEWED'}});
 for(const [moment,value] of [['PRE','A'],['POST','B']]) {const key=createHash('sha256').update(JSON.stringify([first.id,'2026-01-01',moment])).digest('hex');const app=await prisma.courseApplication.create({data:{courseId:publishedCourse.id,definitionId:first.id,date:'2026-01-01',moment,contextKey:key}});const sub=await prisma.submission.create({data:{surveyDefinitionId:first.id,jotformSubmissionId:'published-'+moment,surveyMoment:moment,reviewSchool:'School',reviewDate:'2026-01-01',reviewActivity:'Activity',rawJsonData:{formID:'fixture',submissionID:'published-'+moment,surveyMoment:moment,answers:[{questionId:'q',value}]} }});await prisma.courseMembership.create({data:{submissionId:sub.id,applicationId:app.id,contextRevision:sub.contextRevision,createdBy:admin.id}});}
 const originalResult=await courseResults(publishedCourse.id,{},admin.id);
 const publication=await prisma.courseEditionPublication.create({data:{courseId:publishedCourse.id,version:1,actorId:admin.id,name:'Publicado',school:'School',surveyDefinitionIds:[first.id],snapshot:{schemaVersion:1,component:'learning',result:originalResult,document:{template:{id:'test'},data:{test:true}}}}});
 await prisma.courseEdition.update({where:{id:publishedCourse.id},data:{status:'COMPLETED'}});
 const filters={definitionId:first.id,from:'2026-01-01',to:'2026-01-01'};
 const aggregateBefore=await publishedReportAggregate(filters,admin.id);assert.ok(aggregateBefore);
 const publishedPreview=(await previewCourseVersionUpdates('fixture',{targetDefinitionId:second.id,courseIds:[publishedCourse.id]},admin.id)).previews[0];assert.equal(publishedPreview.compatible,true,JSON.stringify(publishedPreview.reasons));
 await updateCourseVersion(publishedCourse.id,{targetDefinitionId:second.id,expectedRevision:publishedPreview.revision,previewHash:publishedPreview.previewHash,reason:'Corregir puntuación'},admin.id);
 const afterCourse=await prisma.courseEdition.findUniqueOrThrow({where:{id:publishedCourse.id}});assert.equal(afterCourse.status,'REVIEWED');assert.equal(afterCourse.primaryDefinitionId,second.id);
 const historical=await publishedCourseReport(publication.id,admin.id);assert.deepEqual(historical.snapshot.result,originalResult);
 const options=await publishedReportFilterOptions(admin.id);assert.equal(options.publications.find(p=>p.id===publication.id).definitionId,first.id);
 assert.deepEqual(await publishedReportAggregate(filters,admin.id),aggregateBefore);
 const historicalViewer=await prisma.user.create({data:{name:'Viewer',username:'history-test',email:'history@test.invalid',password:'unused',role:'REPORT_VIEWER',organizationId:org.id,siteIds:[site.id],excludedSurveyDefinitionIds:[second.id]}});
 assert.equal((await publishedCourseReport(publication.id,historicalViewer.id)).id,publication.id);
 assert.ok((await publishedReportFilterOptions(historicalViewer.id)).publications.some(p=>p.id===publication.id));
 assert.ok(await publishedReportAggregate(filters,historicalViewer.id));
 const deniedViewer=await prisma.user.create({data:{name:'Denied',username:'history-denied-test',email:'history-denied@test.invalid',password:'unused',role:'REPORT_VIEWER',organizationId:org.id,siteIds:[site.id],excludedSurveyDefinitionIds:[first.id]}});
 await assert.rejects(()=>publishedCourseReport(publication.id,deniedViewer.id),{statusCode:404});
 const anotherSite=await prisma.site.create({data:{name:'Another site',organizationId:org.id}});
 const outside=await prisma.user.create({data:{name:'Outside',username:'outside-test',email:'outside@test.invalid',password:'unused',role:'REPORT_VIEWER',organizationId:org.id,siteIds:[anotherSite.id]}});
 await assert.rejects(()=>publishedCourseReport(publication.id,outside.id),{statusCode:404});
 assert.equal(await publishedReportAggregate(filters,outside.id),null);



 const scoped=await prisma.user.create({data:{name:'Scoped',username:'scoped-test',email:'scoped@test.invalid',password:'unused',role:'FUNCTIONALITY_USER',organizationId:org.id,siteIds:[site.id]}});
 await assert.rejects(()=>listCourseVersionCandidates('fixture',scoped.id),{statusCode:403});
 const third=await def(3,true);await prisma.question.updateMany({where:{surveyDefinitionId:third.id},data:{options:['A','C']}});
 const incompatible=(await previewCourseVersionUpdates('fixture',{targetDefinitionId:third.id,courseIds:[course.id]},admin.id)).previews[0];
 assert.equal(incompatible.compatible,false);assert.ok(incompatible.reasons.some(reason=>reason.includes('opciones')));
 await prisma.coursePublication.create({data:{siteId:site.id,school:'Legacy',date:'2026-01-01',version:1,surveyDefinitionIds:[second.id],snapshot:{},actorId:admin.id}});
 const legacyBlocked=(await previewCourseVersionUpdates('fixture',{targetDefinitionId:third.id,courseIds:[course.id]},admin.id)).previews[0];
 assert.ok(legacyBlocked.reasons.some(reason=>reason.includes('publicación histórica')));

 await assert.rejects(()=>updateCourseVersion(course.id,{targetDefinitionId:third.id,expectedRevision:incompatible.revision,previewHash:incompatible.previewHash,reason:'Revisión de opciones'},admin.id));
 assert.equal((await prisma.courseEdition.findUniqueOrThrow({where:{id:course.id}})).primaryDefinitionId,second.id);
 console.log('✓ Actualización sintética atómica, revisión obsoleta e historial verificadas');
} finally { await prisma.$disconnect(); }
