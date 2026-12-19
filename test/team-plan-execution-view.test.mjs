import test from 'node:test';
import assert from 'node:assert/strict';
import {projectPlanExecution} from '../console/team-plan-execution-view.mjs';
const plan={requestId:'snake',requestRevision:3,version:2,state:'finalized',updatedAt:1,nodes:[
 {id:'build',parentId:null,kind:'phase',title:'开发'},
 {id:'modules',parentId:'build',kind:'group',title:'模块'},
 {id:'logic',parentId:'modules',kind:'task',title:'规则',memberId:'a',requiredRole:'developer',generation:1,dependsOn:[]},
 {id:'ui',parentId:'modules',kind:'task',title:'界面',memberId:'b',requiredRole:'developer',generation:1,dependsOn:[]},
 {id:'verify',parentId:null,kind:'phase',title:'测试'},
 {id:'integration',parentId:'verify',kind:'task',title:'联调',memberId:'c',requiredRole:'qa',generation:1,dependsOn:['logic','ui']}
]};
const members=['a','b','c'].map((id,i)=>({id,generation:1,role:i===2?'qa':'developer',state:'idle'}));
const task=(nodeId,id,state='ready',rest={})=>{
 const n=plan.nodes.find(n=>n.id===nodeId);
 return {id,title:n.title,state,productRequestId:'snake',approvedRevision:3,requiredRole:n.requiredRole,executionHold:false,
  dependencies:n.dependsOn.map(d=>d+'-id'),hierarchicalPlan:{version:2,nodeId,memberId:n.memberId,generation:1},...rest};
};
const run=(tasks,opt={})=>projectPlanExecution({plans:[plan],tasks,members,executionEnabled:true,...opt})[0];

test('stage rollup counts only leaf tasks and a downstream task waits on actual acceptance',()=>{
 const [a,b,c]=[task('logic','logic-id','completed',{evidenceId:'review-1'}),task('ui','ui-id','review',{evidenceId:'test-1'}),
  task('integration','integration-id')];
 const v=run([a,b,c]);
 assert.equal(v.state,'awaiting_acceptance');
 assert.deepEqual([v.totals.total,v.totals.accepted,v.totals.review,v.totals.waiting],[3,1,1,1]);
 assert.equal(v.groups.find(g=>g.nodeId==='build').totals.total,2);
 assert.equal(v.groups.find(g=>g.nodeId==='modules').totals.accepted,1);
 assert.equal(v.groups.find(g=>g.nodeId==='verify').totals.waiting,1);
 assert.equal(v.items[2].status,'waiting_dependencies');
 assert.deepEqual(v.items[2].dependencies,[{taskId:'ui-id',title:'界面'}]);
 const next=run([a,{...b,state:'completed',evidenceId:'review-2'},c]);
 assert.equal(next.items[2].status,'awaiting_dispatch');
 assert.equal(run([a,{...b,state:'completed',evidenceId:'review-2'},{...c,state:'completed',evidenceId:'review-3'}]).state,'accepted');
});
test('held, missing, stale, failed or uncertain states cannot turn into completed work',()=>{
 const a=task('logic','logic-id','completed'),b=task('ui','ui-id','blocked'),c=task('integration','integration-id');
 const v=run([a,b,c]);
 assert.equal(v.state,'attention');assert.equal(v.totals.accepted,0);
 assert.equal(v.items[0].status,'completion_unverified');
 assert.equal(v.items[2].status,'dependency_blocked');
 assert.equal(run([]).state,'not_generated');
 assert.equal(run([a,b]).state,'integrity_warning');
 assert.equal(run([a,b,{...c,hierarchicalPlan:{...c.hierarchicalPlan,version:1}}]).state,'integrity_warning');
 const held=run([a,b,c].map(t=>({...t,state:'ready',executionHold:true})));
 assert.equal(held.state,'awaiting_release');
 const fresh=[{...a,state:'assigned'}, {...b,state:'ready'},c];
 const unread=run(fresh,{dispatches:[{task_id:'logic-id',state:'uncertain'}],members:[members[0],{...members[1],generation:2},members[2]]});
 assert.equal(unread.items[0].status,'delivery_uncertain');
 assert.equal(unread.items[1].status,'binding_changed');
});
