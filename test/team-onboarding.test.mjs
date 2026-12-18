import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamOnboarding} from '../console/team-onboarding.mjs';
import {ensureDefaultTeamRoleProfile} from '../console/team-default-roles.mjs';
test('onboarding provides stable digest and rejects changed identity',async()=>{
 const info={projectKey:'p',memberId:'m',generation:1,permissions:[]};
 const organization={relationships:()=>({superiors:[],subordinates:[],peers:[]})};
 const onboard=createTeamOnboarding({whoami:async()=>info,organization,resolveProjectBrief:async()=> 'Project brief'});
 const a=await onboard({}),b=await onboard({});
 assert.equal(a.digest,b.digest);assert.deepEqual(a.employee.permissions,[]);
 let n=0;const changed=createTeamOnboarding({whoami:async()=>({...info,generation:++n}),organization});
 await assert.rejects(changed({}),/context_changed/);
});
test('default role profile preserves existing customization and grants nothing',()=>{
 let saved=null;
 const profiles={get:()=>saved,save:(_p,_r,v)=>(saved=v)};
 const args={profiles,projectTypes:{typeOf:()=> 'development'},projectKey:'p',role:'developer'};
 assert.deepEqual(ensureDefaultTeamRoleProfile(args).requestedCapabilities,[]);
 saved={responsibilities:'custom'};
 assert.equal(ensureDefaultTeamRoleProfile(args).responsibilities,'custom');
});
