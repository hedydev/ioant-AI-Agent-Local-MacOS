import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamSkillRegistry} from '../console/team-skill-registry.mjs';
import {loadTeamRoleSkills} from '../console/team-skill-loader.mjs';
test('only approved immutable project skill versions load',async()=>{
 const registry=openTeamSkillRegistry(':memory:');
 try{
 const input={projectKey:'p',id:'coding',version:'1',content:'Write tests'};
 registry.register(input);
 assert.equal(registry.resolve(input),null);
 registry.approve('p','coding','1');
 const args={projectKey:'p',role:'developer',profile:{projectKey:'p',role:'developer',skills:['coding']},resolveSkill:registry.resolve};
 assert.equal((await loadTeamRoleSkills(args))[0].content,'Write tests');
 assert.equal(registry.resolve({...input,projectKey:'other'}),null);
 assert.throws(()=>registry.register({...input,content:'Changed'}),/conflict/);
 }finally{registry.close();}
});

test('inventory isolates projects and exposes only version metadata',()=>{
 const registry=openTeamSkillRegistry(':memory:');
 try{
 for(const version of ['1','2'])registry.register({projectKey:'p',id:'coding',version,content:'Instructions '+version});
 registry.register({projectKey:'other',id:'coding',version:'3',content:'Other'});
 registry.approve('p','coding','2');
 const rows=registry.list('p');
 assert.deepEqual(rows.map(r=>[r.version,r.active]),[['1',false],['2',true]]);
 assert.ok(rows.every(r=>!Object.hasOwn(r,'content')));
 assert.equal(registry.list('other').length,1);
 }finally{registry.close();}
});
