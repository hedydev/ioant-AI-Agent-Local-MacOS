import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamSkillRegistry} from '../console/team-skill-registry.mjs';
import {updateRoleSkills} from '../console/team-role-skill-policy.mjs';
test('role update preserves duties and permissions, requires the active skill in the same project and checks revision',()=>{
 const registry=openTeamSkillRegistry(':memory:');
 try{
  for(const [projectKey,id] of [['one','available'],['one','draft'],['two','foreign']])
   registry.register({projectKey,id,version:'v1',content:'# Rules'});
  registry.approve('one','available','v1');registry.approve('two','foreign','v1');
  let old={revision:5,responsibilities:'Implement changes',requestedCapabilities:['git.read'],skills:['legacy']},writes=0;
  const roleProfiles={get:(p,r)=>p==='one'&&r==='developer'?old:null,save:(p,r,next)=>{
   writes++;assert.equal(p,'one');assert.equal(r,'developer');assert.equal(next.expectedRevision,5);
   const {expectedRevision,...profile}=next;return old={...profile,revision:6};
  }};
  const args={roleProfiles,skills:registry,projectKey:'one',role:'developer',expectedRevision:5};
  for(const id of ['draft','foreign'])assert.throws(()=>updateRoleSkills({...args,skillIds:[id]}),/skill_not_active/);
  assert.throws(()=>updateRoleSkills({...args,role:'lead',skillIds:[]}),/role_profile_missing/);
  assert.throws(()=>updateRoleSkills({...args,skillIds:['available','available']}),/invalid_role_skills/);
  assert.equal(updateRoleSkills({...args,skillIds:['legacy']}).revision,5);assert.equal(writes,0);
  assert.deepEqual(updateRoleSkills({...args,skillIds:['available']}),{revision:6,responsibilities:'Implement changes',requestedCapabilities:['git.read'],skills:['available']});
  assert.throws(()=>updateRoleSkills({...args,skillIds:[]}),/stale_role_profile/);
  assert.equal(writes,1);
 }finally{registry.close();}
});
