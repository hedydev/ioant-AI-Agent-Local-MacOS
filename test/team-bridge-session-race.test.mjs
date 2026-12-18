import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamChatBridge} from '../console/team-chat-bridge.mjs';
test('session change during capability check prevents send',async()=>{
 const scope={projectKey:'p',memberId:'m',generation:1,dispatchId:'d'};
 let sessionId='old',sends=0;
 const provider={capabilities:async()=>{sessionId='new';return {authorized:true,supported:true,unattendedDispatch:true};},send:async()=>{sends++;},verifyReceipt:async()=>true};
 const bridge=createTeamChatBridge({resolveSession:async()=>({...scope,verified:true,sessionId,provider:'p'}),providers:new Map([['p',provider]])});
 await assert.rejects(bridge.send({scope,deliveryKey:'d',context:{digest:'a'.repeat(64)}}),/session_changed/);
 assert.equal(sends,0);
 sessionId='old';provider.verifyReceipt=async()=>{sessionId='new';return true;};
 assert.equal(await bridge.verifyAck(scope,{deliveryKey:'d',sessionId:'old',generation:1}),false);
});
