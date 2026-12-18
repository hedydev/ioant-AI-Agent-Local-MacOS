import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamRuntime} from '../console/team-runtime.mjs';

test('stopping automatic runtime prevents dispatch after pending availability',async()=>{
 let entered,release;
 const started=new Promise(resolve=>{entered=resolve;});
 const gate=new Promise(resolve=>{release=resolve;});
 let dispatches=0;
 const runtime=createTeamRuntime({
  snapshot:async()=>({
   tasks:[{projectKey:'p',id:'t',state:'ready',revision:1,dependencies:[]}],
   members:[{project_key:'p',id:'m',state:'idle',role:'developer',task_id:null,session_key:'s',generation:1}],
   health:[{projectKey:'p',memberId:'m',generation:1,state:'idle'}]
  }),
  bridge:{availability:async()=>{entered();return gate;}},
  dispatcher:{dispatch:async()=>{dispatches++;throw Error('unexpected dispatch');}},
  events:{publish:()=>{}}
 });
 runtime.start('p');
 try{
  await started;
  const stopping=runtime.stop('p');
  release({mode:'automatic'});
  assert.equal(await stopping,true);
  assert.equal(dispatches,0);
  assert.equal(runtime.status('p').automatic,false);
  assert.equal(runtime.status('p').inFlight,false);
 }finally{release({mode:'automatic'});await runtime.stop('p');}
});

test('runtime reconciles before reading scheduling state and blocks on recovery failure',async()=>{
 let ready=false,fail=false;
 const calls=[];
 const runtime=createTeamRuntime({
  reconcilePending:async p=>{calls.push('recover:'+p);if(fail)throw Error('recovery_failed');ready=true;},
  snapshot:async()=>{calls.push('snapshot');assert.equal(ready,true);return {tasks:[],members:[],health:[]};},
  bridge:{},dispatcher:{},events:{}
 });
 await runtime.tick('p');
 assert.deepEqual(calls,['recover:p','snapshot']);
 fail=true;
 await assert.rejects(()=>runtime.tick('p'),/recovery_failed/);
 assert.deepEqual(calls,['recover:p','snapshot','recover:p']);
 assert.equal(runtime.status('p').state,'failed');
});
