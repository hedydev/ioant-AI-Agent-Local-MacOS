import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamProviderAdapter} from '../console/team-provider-adapter.mjs';
test('provider adapter rejects shared sessions and distinguishes accepted from completed',async()=>{
 const session={sessionId:'s',projectKey:'p',memberId:'m',generation:1};
 const scope={...session,dispatchId:'d'};
 let shared=true,responseState='running',sends=0;
 const evidence=()=>({...session,verified:true,authorized:true,shared,supported:true,unattendedDispatch:true});
 const adapter=createTeamProviderAdapter({transport:{describeSession:async()=>evidence(),submit:async()=>{sends++;return {sessionId:'s',generation:1,deliveryKey:'d'};},inspectDelivery:async()=>({...evidence(),deliveryKey:'d',accepted:true,responseState})}});
 const input={session,scope,deliveryKey:'d',context:{}};
 await assert.rejects(adapter.send(input),/denied/);assert.equal(sends,0);
 shared=false;const receipt=await adapter.send(input);
 assert.equal(await adapter.verifyReceipt({session,scope,receipt}),true);
 assert.equal(await adapter.verifyCompletion({session,scope,receipt}),false);
 responseState='completed';assert.equal(await adapter.verifyCompletion({session,scope,receipt}),true);
 assert.equal(await adapter.verifyReceipt({session,scope,receipt:{...receipt,generation:2}}),false);
});
