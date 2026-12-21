import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createValidationArchive,isArchivedValidationAction} from '../console/team-validation-archive.mjs';
const old='10000000-0000-4000-b000-000000000001',fresh='10000000-0000-4000-b000-000000000002';
const archive=createValidationArchive(JSON.stringify([{projectKey:'lab',requestId:old}]));
test('archival is an exact project and immutable request match; source rows are unchanged',()=>{
 const requests=Object.freeze([Object.freeze({id:old}),Object.freeze({id:fresh})]);
 const tasks=Object.freeze([Object.freeze({id:'test',productRequestId:old}),Object.freeze({id:'normal',productRequestId:fresh}),Object.freeze({id:'manual'})]);
 assert.deepEqual(archive.requests('lab',requests).map(x=>x.id),[fresh]);
 assert.deepEqual(archive.tasks('lab',tasks).map(x=>x.id),['normal','manual']);
 assert.equal(requests.length,2);assert.equal(tasks.length,3);
 assert.deepEqual(archive.tasks('other',tasks),tasks);
 assert.equal(archive.entries('lab'),1);assert.equal(archive.entries('other'),0);
 assert.deepEqual(archive.plans('lab',[{requestId:old},{requestId:fresh}]),[{requestId:fresh}]);
 assert.deepEqual(archive.reports('lab',[{request_id:old},{request_id:fresh}]),[{request_id:fresh}]);
});
test('archived records cannot be posted to, approved, or released via official controls',()=>{
 for(const action of ['readPlanRoom','postPlanRoom','sendOwnerLeadProposal','releaseFinalizedTaskPlan','decideProductReport','beginAutonomousDelivery']){
  assert.equal(isArchivedValidationAction(archive,{projectKey:'lab',id:old,action}),true);
  assert.equal(isArchivedValidationAction(archive,{projectKey:'other',id:old,action}),false);
  assert.equal(isArchivedValidationAction(archive,{projectKey:'lab',id:fresh,action}),false);
 }
 assert.deepEqual(createValidationArchive().requests('lab',[{id:old}]),[{id:old}]);
 assert.throws(()=>createValidationArchive('{"requestId":"*"}'),/invalid_validation_archive/);
});
