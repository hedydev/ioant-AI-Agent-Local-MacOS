import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamMessageScheduler} from '../console/team-message-scheduler.mjs';
test('scheduler skips busy employees and delivered messages',async()=>{
 const sent=[];
 const scheduler=createTeamMessageScheduler({
 members:{list:()=>['a','b','c'].map(id=>({id,generation:1,state:'working',session_key:id}))},
 mailbox:{inbox:(_p,m)=>[{id:'old',recipient:m},{id:'new',recipient:m}]},
 execution:{active:(_p,m)=>m==='a',find:(_p,_m,_g,k)=>k==='msg:old'},
 delivery:{deliver:async(_p,m)=>{sent.push(m.recipient);return {state:'settled'};}}
 });
 const results=await scheduler.tick('p',{maxAttempts:1});
 assert.deepEqual(sent,['b']);assert.equal(results[0].messageId,'new');
});
