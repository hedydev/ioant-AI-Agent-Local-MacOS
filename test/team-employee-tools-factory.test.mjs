import test from 'node:test';
import assert from 'node:assert/strict';
import {createEmployeeToolsFactory} from '../console/team-employee-tools-factory.mjs';
test('employee tools use trusted enrollment and cannot override identity',async()=>{
 let identity={projectKey:'p',memberId:'m',generation:1,sessionKey:'s'},verified=true;
 const factory=createEmployeeToolsFactory({service:{createBoundDevelopmentTools:x=>x},resolveEnrollment:async()=>identity,verifyEnrollment:async()=>verified,developmentOptions:{identity:{projectKey:'wrong'}}});
 const tools=await factory({binding:{projectKey:'p'}});
 assert.equal(tools.identity.memberId,'m');
 await assert.rejects(factory({binding:{projectKey:'other'}}),/unverified/);
 verified=false;
 await assert.rejects(factory({binding:{projectKey:'p'}}),/unverified/);
 assert.equal(await tools.verifyBinding(identity),false);
});
