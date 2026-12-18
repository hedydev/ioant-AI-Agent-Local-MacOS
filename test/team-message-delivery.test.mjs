import test from 'node:test';
import assert from 'node:assert/strict';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createTeamMessageDelivery} from '../console/team-message-delivery.mjs';
test('message waits for response lane and ambiguous delivery is not replayed',async()=>{
 const execution=openEmployeeExecution(':memory:');
 let idle=false,sends=0;
 const d=createTeamMessageDelivery({execution,resolveRecipient:async()=>({verified:true,id:'b',projectKey:'p',generation:1,state:'working',responseIdle:idle}),send:async()=>{sends++;throw Error('unknown');},verifyDelivery:async()=>false,verifyCompletion:async(_l,r)=>r?.completed===true});
 const msg={id:'m1',project:'p',recipient:'b'};
 try{
 assert.equal((await d.deliver('p',msg)).state,'queued');
 idle=true;
 const first=await d.deliver('p',msg);
 assert.equal(first.state,'uncertain');
 assert.equal((await d.deliver('p',msg)).deliveryAttempted,false);
 assert.equal((await d.deliver('p',{...msg,id:'m2'})).state,'queued');
 assert.equal(sends,1);
 await d.reconcile('p',first.executionId,{completed:true});
 assert.equal((await d.deliver('p',{...msg,id:'m2'})).state,'uncertain');
 }finally{execution.close();}
});
