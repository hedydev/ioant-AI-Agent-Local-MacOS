import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamSelfAwareness} from '../console/team-self-awareness.mjs';
test('employee reads current responsibilities and effective permissions without session secret',async()=>{
 let member={project_key:'p',id:'m',name:'Dev',role:'developer',generation:1,session_key:'secret',state:'working',task_id:'t',dispatch_id:'d'};
 let profile={projectKey:'p',role:'developer',revision:1,responsibilities:'Implement',skills:[],requestedCapabilities:['source.read']};
 let allowed=['source.read'];
 const whoami=createTeamSelfAwareness({members:{get:()=>member},profiles:{get:()=>profile},skills:{resolve:()=>null},grants:{resolve:()=>({projectAllowed:allowed,taskAllowed:allowed,sessionAllowed:allowed})},tasks:{get:()=>({id:'t',title:'Task',state:'assigned'})},projectTypes:{typeOf:()=> 'development'},resolveIdentity:async()=>({verified:true,projectKey:'p',memberId:'m',generation:1,sessionKey:'secret'})});
 const first=await whoami({});
 assert.deepEqual(first.permissions,['source.read']);
 assert.equal(first.responsibilities,'Implement');
 assert.ok(!JSON.stringify(first).includes('secret'));
 allowed=[];profile={...profile,revision:2,responsibilities:'Review'};
 const next=await whoami({});
 assert.deepEqual(next.permissions,[]);assert.equal(next.responsibilities,'Review');
 member={...member,generation:2};
 await assert.rejects(whoami({}),/stale/);
});
