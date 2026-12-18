import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectTeamReadiness} from '../console/team-readiness.mjs';
test('configuration readiness is not live verification',()=>{
 const a=inspectTeamReadiness({});
 assert.equal(a.configurationReady,false);
 const b=inspectTeamReadiness({adapters:{resolveSessionEvidence(){throw Error('must not invoke');}},providers:new Map([['test',{capabilities(){},send(){},verifyReceipt(){}}]]),policy:{authorized:true,requireOnboarding:true},responseEnabled:true,messageEnabled:true});
 assert.equal(b.configurationReady,true);
 assert.equal(b.liveVerified,false);
});
