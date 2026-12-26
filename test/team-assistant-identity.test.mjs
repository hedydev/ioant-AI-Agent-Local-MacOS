import test from 'node:test';
import assert from 'node:assert/strict';
import {createAssistantIdentityReader} from '../console/team-assistant-identity.mjs';
import {officeAssistantName,officeAssistantTitle} from '../console/web/team-ceo-workbench-ui.js';
import {openCeoWorkbench} from '../console/ceo-workbench-store.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
const profileId='48da05a5-6aa7-4184-b4ec-f207369a0788',generation='27a405a5-6aa7-4184-b4ec-f207369a0788';
const token='a'.repeat(64),stamp=10000;
const base={port:34567,token,profileId,generation},wire={identity:{profileId,generation,displayName:'小跳蛙',observedAt:stamp-100},serverNow:stamp};
const response=v=>new Response(JSON.stringify(v));
test('exact minimal route, renames without scope or capability changes',async()=>{
 let payload=wire;
 const read=createAssistantIdentityReader({...base,fetchImpl:async(url,options)=>{
  assert.equal(url,'http://127.0.0.1:34567/v1/provider/dot-identity');assert.equal(options.headers.authorization,'Bearer '+token);assert.equal(options.redirect,'error');return response(payload);
 }});
 assert.equal((await read()).displayName,'小跳蛙');payload={...wire,identity:{...wire.identity,displayName:'New Frog'}};
 assert.equal((await read()).displayName,'New Frog');assert.deepEqual(Object.keys(await read()).sort(),['ageMs','displayName']);
});
test('unbound, switched Profile or generation, invalid name, stale, leaked fields fail closed',async()=>{
 for(const value of [null,{...wire,identity:null},{...wire,identity:{...wire.identity,profileId:generation}},{...wire,identity:{...wire.identity,generation:profileId}},{...wire,identity:{...wire.identity,displayName:'bad\u202e'}},{...wire,identity:{...wire.identity,observedAt:stamp+1}},{...wire,serverNow:stamp+20000},{...wire,messages:[]},{...wire,identity:{...wire.identity,draft:'private'}}]){
  const read=createAssistantIdentityReader({...base,fetchImpl:async()=>response(value)});assert.equal(await read(),null);
 }
 let calls=0;const fail=async()=>{calls++;throw Error('not allowed');};assert.equal(await createAssistantIdentityReader({...base,profileId:'',fetchImpl:fail})(),null);assert.equal(calls,0);
 assert.equal(await createAssistantIdentityReader({...base,fetchImpl:async()=>new Response('x'.repeat(2049))})(),null);
});
test('display identity expires, unknown falls back, role never changes',()=>{
 assert.equal(officeAssistantName({displayName:'小跳蛙',ageMs:20},100),'小跳蛙');
 assert.equal(officeAssistantName({displayName:'New Frog',ageMs:20},15000),'CEO 助理');
 assert.equal(officeAssistantName(null),'CEO 助理');
 assert.equal(officeAssistantTitle('CEO 助理'),'CEO 助理');
 assert.equal(officeAssistantTitle('New Frog'),'New Frog · CEO 助理');
});
test('only owner can obtain display projection, no routing or worker permission',async()=>{
 const work=openCeoWorkbench(':memory:');let n=0;
 try{const operator=createTeamOperator({service:{},authorize:async()=>false,ceoWorkbench:work,readAssistantIdentity:async()=>{n++;return {displayName:'New Frog',ageMs:5};}});
 await assert.rejects(operator({kind:'employee'},{action:'ceoRunnerStatus'}),/denied/);
 await assert.rejects(operator({kind:'local-console'},{action:'ceoRunnerStatus',profileId}),/invalid/);
 assert.equal(n,0);const r=await operator({kind:'local-console'},{action:'ceoRunnerStatus'});assert.deepEqual(r.assistantIdentity,{displayName:'New Frog',ageMs:5});
 assert.equal(r.rows,undefined);assert.equal(r.runnerActivity,null);assert.deepEqual((await operator({kind:'local-console'},{action:'ceoWorkbenchList'})).assistantIdentity,r.assistantIdentity);
 }finally{work.close();}
});
