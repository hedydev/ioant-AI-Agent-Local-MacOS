import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamRoleProfiles} from '../console/team-role-profile.mjs';
test('role profile changes require exact revision and registered role',()=>{
 const profiles=openTeamRoleProfiles(':memory:',{hasRole:(p,r)=>p==='p'&&r==='planner'});
 try{
 const input={responsibilities:'Plan tasks',skills:['planning'],requestedCapabilities:['shell']};
 const profile=profiles.save('p','planner',input);
 assert.equal(profile.revision,1);
 assert.equal(profile.grants,undefined);
 assert.equal(profiles.get('other','planner'),null);
 assert.throws(()=>profiles.save('other','planner',input),/invalid/);
 assert.throws(()=>profiles.save('p','planner',input),/stale/);
 assert.equal(profiles.save('p','planner',{...input,expectedRevision:1}).revision,2);
 }finally{profiles.close();}
});
