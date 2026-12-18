import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamMessageScheduler} from '../console/team-message-scheduler.mjs';
test('scheduler advances beyond first hundred previously delivered messages',async()=>{
 const rows=Array.from({length:100},(_,i)=>({id:'m'+i,created_at:i}));
 const scheduler=createTeamMessageScheduler({members:{list:()=>[{id:'a',session_key:'s',generation:1,state:'idle'}]},mailbox:{pendingPage:(p,m,{after})=>after?[{id:'new',created_at:101}]:rows},execution:{active:()=>null,find:(p,m,g,k)=>k==='msg:new'?null:{state:'settled'}},delivery:{deliver:async()=>({state:'settled'})}});
 assert.deepEqual(await scheduler.tick('p'),[]);
 assert.equal((await scheduler.tick('p'))[0].messageId,'new');
});
