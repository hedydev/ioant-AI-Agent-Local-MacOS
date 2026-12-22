import test from 'node:test';
import assert from 'node:assert/strict';
import {boundEmployeeModelEvidence} from '../console/team-chatdock-verification.mjs';
const member={id:'person',generation:3,session_key:'same-chat',state:'idle'};
const receipt={project_key:'team',member_id:'person',generation:3,conversation_id:'same-chat',state:'complete',verifiedInstant:true,updated_at:123,actualModel:'gpt-instant-fallback'};
const unknown={requestedMode:'instant',currentMode:'unknown',lastVerifiedMode:null,source:null,observedAt:null,actualModel:null};
test('uses exact historical creation picker proof without claiming live state or equating fallback slug with selected mode',()=>{
 assert.deepEqual(boundEmployeeModelEvidence('team',member,receipt),{...unknown,lastVerifiedMode:'instant',source:'creation',observedAt:123,actualModel:'gpt-instant-fallback'});
 assert.equal(boundEmployeeModelEvidence('team',member,{...receipt,actualModel:'<unknown>'}).actualModel,null);
});
test('older generation, wrong chat/project, unproven receipt and old rows remain unknown',()=>{
 for(const bad of [null,{project_key:'other'},{member_id:'different'},{generation:2},{conversation_id:'prior-chat'},{state:'pending'},{verifiedInstant:false}])
  assert.deepEqual(boundEmployeeModelEvidence('team',member,bad?{...receipt,...bad}:bad),unknown);
 assert.equal(boundEmployeeModelEvidence('team',{...member,state:'retired'},receipt),null);
});
