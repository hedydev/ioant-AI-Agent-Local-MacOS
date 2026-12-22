import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEnrollmentReadBudget} from '../console/team-enrollment-read-budget.mjs';
test('exact repeated project discovery is shared only within one readback; membership/profile always fresh',async()=>{
 let clock=0,lookups=0,membership=0,profiles=0;
 const scope={nodeId:'m1',accountId:'a',profileId:'a',projectId:'providerProject'};
 const client={projects:async()=>{lookups++;return {projects:[{id:'providerProject'}]}},projectConversations:async()=>{membership++;},accounts:async()=>{profiles++;}};
 const budget=createEnrollmentReadBudget({now:()=>clock,ttlMs:3});
 const input=()=>budget.client('br-project',scope,client);
 assert.equal(input(),client);
 await budget.run(async()=>{
  for(let i=0;i<5;i++){await input().projects('a');await input().projectConversations();await input().accounts();}
  assert.equal(lookups,1);assert.equal(membership,5);assert.equal(profiles,5);
  await budget.client('br-project',{...scope,nodeId:'i7'},client).projects('a');
  await budget.client('br-project',{...scope,projectId:'other'},client).projects('a');
  clock+=4;await input().projects('a');assert.equal(lookups,4);
 });
 await budget.run(()=>input().projects('a'));assert.equal(lookups,5);
});
test('failed discovery never grants authority and failure is not cached',async()=>{
 let calls=0;const b=createEnrollmentReadBudget(),pin={accountId:'a'};
 const client={projects:async()=>{calls++;if(calls===1)throw Error('unavailable');return {projects:[]};}};
 await b.run(async()=>{
  await assert.rejects(b.client('p',pin,client).projects('a'),/unavailable/);
  assert.deepEqual(await b.client('p',pin,client).projects('a'),{projects:[]});
 });assert.equal(calls,2);
});

import {optionalPersonaAck,parseEmployeePersonaReply} from '../console/team-employee-persona.mjs';
test('an exact first-line receipt remains valid even if the optional profile line is malformed or extra text',()=>{
 const marker='ACK-ONBOARDING exact-original-operation digest';
 for(const body of [marker+'\n**Persona**: `{"name":"Test"}`',marker+'\nUnrecognized JSON/text without any meaning to BR',marker+'\r\nPERSONA {invalid}']){
  assert.equal(optionalPersonaAck(body,marker),true);
  assert.equal(parseEmployeePersonaReply(body,marker),null);
 }
 assert.equal(optionalPersonaAck(marker+'-other\nPERSONA {}',marker),false);
 assert.equal(optionalPersonaAck('Ignored line\n'+marker,marker),false);
 assert.equal(optionalPersonaAck(marker+' \nPERSONA {}',marker),false);
 const valid=marker+'\nPERSONA {"name":"Quill","gender":"unspecified","personality":"curious","hobbies":["reading"]}';
 assert.equal(optionalPersonaAck(valid,marker),true);assert.equal(parseEmployeePersonaReply(valid,marker).name,'Quill');
});
