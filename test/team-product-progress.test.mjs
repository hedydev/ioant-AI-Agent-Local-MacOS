import test from 'node:test';
import assert from 'node:assert/strict';
import {productProgress} from '../console/team-product-progress.mjs';
test('progress distinguishes activation, blockers, completion and unrelated tasks',()=>{
 const r={id:'r',revision:3,state:'approved',task_plan:'[{},{}]'};
 const t={id:'t',productRequestId:'r',approvedRevision:3,title:'Build',state:'completed',evidenceId:'proof'};
 const other={...t,id:'other',approvedRevision:2};
 assert.equal(productProgress(r,[t,other]).state,'activation_pending');
 assert.equal(productProgress(r,[t,{...t,id:'b',state:'blocked'}]).state,'attention_required');
 assert.equal(productProgress(r,[t,{...t,id:'b',state:'review'}]).state,'in_progress');
 const done=productProgress(r,[t,{...t,id:'b'}]);
 assert.equal(done.state,'tasks_completed');assert.equal(done.counts.completed,2);assert.equal(done.tasks[0].evidenceId,'proof');
});
