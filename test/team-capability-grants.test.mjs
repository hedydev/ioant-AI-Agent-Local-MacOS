import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamCapabilityGrants} from '../console/team-capability-grants.mjs';
import {resolveRoleCapabilities} from '../console/team-role-capabilities.mjs';
test('grants deny by default and old generations cannot inherit access',()=>{
 const grants=openTeamCapabilityGrants(':memory:');
 const lease={projectKey:'p',taskId:'t',memberId:'m',generation:1};
 const profile={projectKey:'p',role:'developer',requestedCapabilities:['source.read']};
 const effective=l=>resolveRoleCapabilities({profile,projectKey:l.projectKey,role:'developer',...grants.resolve(l)});
 try{
 assert.deepEqual(effective(lease),[]);
 for(const [kind,subject] of [['project','p'],['task','t'],['session','m:1']])grants.save('p',{kind,subject,expectedRevision:0,capabilities:['source.read']});
 assert.deepEqual(effective(lease),['source.read']);
 assert.deepEqual(effective({...lease,generation:2}),[]);
 grants.save('p',{kind:'session',subject:'m:1',expectedRevision:1,capabilities:[]});
 assert.deepEqual(effective(lease),[]);
 assert.throws(()=>grants.save('p',{kind:'session',subject:'m:1',expectedRevision:1,capabilities:['source.read']}),/conflict/);
 }finally{grants.close();}
});

test('grant inventory is project scoped and preserves revocation revision',()=>{
 const g=openTeamCapabilityGrants(':memory:');
 try{
 g.save('p',{kind:'project',subject:'p',expectedRevision:0,capabilities:['source.read']});
 g.save('other',{kind:'project',subject:'other',expectedRevision:0,capabilities:['shell.execute']});
 g.save('p',{kind:'project',subject:'p',expectedRevision:1,capabilities:[]});
 assert.deepEqual(g.list('p'),[{kind:'project',subject:'p',revision:2,capabilities:[]}]);
 assert.equal(g.list('unknown').length,0);
 }finally{g.close();}
});
