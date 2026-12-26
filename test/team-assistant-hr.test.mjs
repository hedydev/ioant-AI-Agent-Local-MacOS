import test from 'node:test';import assert from 'node:assert/strict';
import {buildAssistantHrQueue} from '../console/team-assistant-hr.mjs';
test('CEO assistant HR queue distinguishes approved slots, pending requests and uncertain prior operations',()=>{
 const input={projectKey:'p',settings:{teamEnabled:true},staffing:{list:p=>{assert.equal(p,'p');return [{id:'pending',role:'qa',count:2,state:'pending',requester:'lead'},{id:'approved',role:'developer',count:3,state:'approved',requester:'lead'}]},slots:(p,id)=>{assert.equal(p,'p');assert.equal(id,'approved');return [{slot:0,member_id:'a'},{slot:1,member_id:'b'},{slot:2,member_id:null}]}},
 members:[{id:'a',name:'A',role:'developer',generation:0,state:'unbound',session_key:'private'},{id:'b',name:'B',role:'developer',generation:0,state:'unbound'},{id:'old',generation:2,state:'retired'}],
 creations:[{memberId:'b',generation:1,requestId:'original',state:'uncertain'}],readiness:[]};
 const h=buildAssistantHrQueue(input);
 assert.equal(h.responsible,'ceo-assistant');assert.equal(h.requests[0].approved,false);
 assert.deepEqual(h.requests[1].slots.map(r=>r.action),['prepare_enrollment','inspect_original_operation','provision_approved_slot']);
 assert.equal(h.onboarding.find(r=>r.memberId==='b').operationId,'original');
 assert.ok(!JSON.stringify(h).includes('private'));assert.equal(h.onboarding.some(r=>r.memberId==='old'),false);
 const paused=buildAssistantHrQueue({...input,settings:{teamEnabled:false}});
 assert.ok(paused.requests[1].slots.every(r=>r.action==='paused'));assert.ok(paused.onboarding.every(r=>r.action==='paused'));
});

import {approvedAssistantEnrollment} from '../console/team-assistant-hr.mjs';
test('approved HR enrollment is scoped to project, assigned slot, current unbound generation and no prior request',()=>{
 const input={requestId:'r',slot:0,memberId:'a',expectedGeneration:0,confirm:true};
 const p={projectKey:'p',settings:{teamEnabled:true},staffing:{list:project=>project==='p'?[{id:'r',role:'qa',state:'approved'}]:[],slots:()=>[{slot:0,member_id:'a'}]},members:{get:(project,id)=>project==='p'&&id==='a'?{id,role:'qa',generation:0,state:'unbound'}:null},creations:{list:()=>[]},input};
 assert.deepEqual(approvedAssistantEnrollment(p),{memberId:'a',expectedGeneration:0,continueEnrollment:true});
 assert.throws(()=>approvedAssistantEnrollment({...p,projectKey:'other'}),/scope_invalid/);
 assert.throws(()=>approvedAssistantEnrollment({...p,input:{...input,memberId:'b'}}),/scope_invalid/);
 assert.throws(()=>approvedAssistantEnrollment({...p,settings:{teamEnabled:false}}),/disabled/);
 assert.throws(()=>approvedAssistantEnrollment({...p,input:{...input,confirm:false}}),/scope_invalid/);
 assert.throws(()=>approvedAssistantEnrollment({...p,creations:{list:()=>[{member_id:'a',generation:1,state:'uncertain'}]}}),/original_operation_exists/);
});

import {createAssistantHrClient} from '../scripts/team-assistant-hr-client.mjs';
test('HR client uses only exact loopback owner actions and never forwards arbitrary operator operations',async()=>{
 const calls=[],token='a'.repeat(64);
 const fetchImpl=async(url,opts)=>{calls.push({url,opts});if(url.endsWith('/autonomous'))return new Response('<meta name="console-token" content="'+token+'">');
  const q=JSON.parse(opts.body);if(q.action==='secretaryDashboard')return Response.json({projects:[{projectKey:'p',hr:{enabled:true,requests:[]}}]});
  return Response.json({state:'reserved'});
 };
 await assert.rejects(createAssistantHrClient({origin:'https://example.test',fetchImpl}),/loopback/);
 const c=await createAssistantHrClient({fetchImpl});assert.deepEqual(await c.list('p'),{enabled:true,requests:[]});assert.equal(c.send,undefined);
 await assert.rejects(c.list('other'),/unavailable/);assert.throws(()=>c.enroll('p',{confirm:false}),/confirmation/);
 const x={requestId:'r',slot:0,memberId:'m',expectedGeneration:0,confirm:true,extra:'ignored'};
 await c.enroll('p',x);const req=JSON.parse(calls.at(-1).opts.body);assert.equal(req.action,'advanceApprovedAssistantEnrollment');assert.equal(req.extra,undefined);assert.equal(calls.at(-1).opts.headers.origin,'http://127.0.0.1:18542');
});
