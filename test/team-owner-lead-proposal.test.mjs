import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamProductRequests} from '../console/team-product-requests.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createOwnerLeadProposal} from '../console/team-owner-lead-proposal.mjs';
const p='fixture-team';
function setup(t){
 const requests=openTeamProductRequests(':memory:'),execution=openEmployeeExecution(':memory:');
 t.after(()=>{requests.close();execution.close()});
 const lead={id:'lead',role:'lead',state:'idle',generation:1,session_key:'lead-session'};
 const f={requests,execution,lead,calls:[],allowed:true,ready:true,reply:null};
 const transport={ready:async()=>f.ready,send:async s=>{f.calls.push(s);if(f.fail)throw Error('unknown transport status')},
  inspect:async s=>f.reply===null?null:{...s,verified:true,reply:JSON.stringify({operationId:s.operationId,kind:'proposal',text:'Review scope and acceptance.',...f.reply})}};
 f.owner=createOwnerLeadProposal({requests,execution,transport,stores:{},members:{list:()=>[lead]},allowed:async k=>k===p&&f.allowed,isReady:()=>true});
 f.args={id:requests.create(p,'Build the fixture').id,expectedRevision:1};
 return f;
}
test('owner sends at most once and reconciles only the verified revision without task authorization',async t=>{
 const f=setup(t);
 const [a,b]=await Promise.all([f.owner.send(p,f.args),f.owner.send(p,f.args)]);
 assert.equal(a.operationId,b.operationId);assert.equal(f.calls.length,1);
 assert.equal((await f.owner.reconcile(p,{...f.args,operationId:a.operationId})).state,'running');
 f.reply={operationId:'wrong'};
 await assert.rejects(f.owner.reconcile(p,{...f.args,operationId:a.operationId}),/format_invalid/);
 assert.equal(f.requests.get(p,f.args.id).state,'submitted');
 f.reply={};
 assert.equal((await f.owner.reconcile(p,{...f.args,operationId:a.operationId})).state,'settled');
 const r=f.requests.get(p,f.args.id);
 assert.equal(r.state,'proposed');assert.equal(r.revision,2);assert.equal(r.task_plan,null);
});
test('uncertain send is not retried and durable clarification can be recovered',async t=>{
 const f=setup(t);f.fail=true;
 const a=await f.owner.send(p,f.args);
 assert.equal(a.state,'uncertain');await f.owner.send(p,f.args);assert.equal(f.calls.length,1);
 f.reply={kind:'clarification',text:'Which platform?'};
 f.requests.askClarification(p,f.args.id,{expectedRevision:1,body:f.reply.text});
 assert.equal((await f.owner.reconcile(p,{...f.args,operationId:a.operationId})).kind,'clarification');
 assert.equal(f.requests.dialogue(p,f.args.id).length,1);
});
test('disabled or not ready cannot reserve or send',async t=>{
 const f=setup(t);f.allowed=false;
 await assert.rejects(f.owner.send(p,f.args),/owner_proposal_denied/);
 f.allowed=true;f.ready=false;
 await assert.rejects(f.owner.send(p,f.args),/lead_provider_not_ready/);
 assert.equal(f.execution.active(p,'lead'),null);assert.deepEqual(f.calls,[]);
});
