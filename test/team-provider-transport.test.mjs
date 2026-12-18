import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamProviderTransport} from '../console/team-provider-transport.mjs';
test('transport bounds scope and evidence',async()=>{
 let calls=0;
 const transport=createTeamProviderTransport({integration:{describeSession:async()=>({data:'x'.repeat(65537)}),submit:async()=>{calls++;return {accepted:true};},inspectDelivery:async()=>({accepted:true})}});
 const session={sessionId:'s',projectKey:'p',memberId:'m',generation:1};
 await assert.rejects(transport.submit({session:{...session,generation:0},deliveryKey:'d',context:{}}),/invalid_provider_transport_scope/);
 await assert.rejects(transport.submit({session,deliveryKey:'d',context:{data:'x'.repeat(262145)}}),/invalid_provider_context/);
 assert.equal(calls,0);
 await assert.rejects(transport.describeSession(session),/invalid_provider_transport_response/);
 assert.equal((await transport.submit({session,deliveryKey:'d',context:{}})).accepted,true);
 assert.equal(calls,1);
});
