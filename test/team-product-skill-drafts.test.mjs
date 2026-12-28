import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamSkillRegistry} from '../console/team-skill-registry.mjs';
import {inspectProductSkillDrafts,stageProductSkillDrafts,gameProductRecruitmentReady,productSkillIds,productDraftVersion,approveGameProductSkills} from '../console/team-product-skill-drafts.mjs';

test('atomic draft batch is idempotent, isolated, and never activates or replaces approved skills',t=>{
 const db=openTeamSkillRegistry(':memory:');t.after(()=>db.close());
 db.register({projectKey:'lab',id:'balance',version:'v1',content:'old approved'});db.approve('lab','balance','v1');
 const drafts=[{id:'balance',version:'v2',content:'review draft'},{id:'level',version:'v1',content:'level draft'}];
 assert.equal(db.registerBatch('lab',drafts).added,2);
 assert.equal(db.registerBatch('lab',drafts).added,0);
 assert.equal(db.resolve({projectKey:'lab',id:'balance'}).version,'v1');
 assert.equal(db.resolve({projectKey:'lab',id:'level'}),null);
 assert.deepEqual(db.list('other'),[]);
 assert.throws(()=>db.registerBatch('lab',[{id:'should-rollback',version:'v1',content:'new'},{...drafts[0],content:'tampered'}]),/skill_version_conflict/);
 assert.equal(db.list('lab').some(x=>x.id==='should-rollback'),false);
});

test('tampered product sources are rejected before any write',async t=>{
 const db=openTeamSkillRegistry(':memory:');t.after(()=>db.close());
 await assert.rejects(stageProductSkillDrafts({registry:db,projectKey:'lab',readDraft:()=>'<tampered>'}),/source_mismatch/);
 assert.equal(inspectProductSkillDrafts(db,'lab').length,7);
 assert.ok(inspectProductSkillDrafts(db,'lab').every(x=>x.status==='missing'));
 assert.equal(db.list('lab').length,0);
});

test('product readiness requires all seven pinned, approved skills and an exact capability-free project profile',()=>{
 const digests=['6a851d81b0977fb6889cd71231bdd36b979a4d3075491d9e5e7547b085ced0d9','7ee810995f2ffbb37ee9323ba68db4d6a977264a817fb49cce9e4e86f74f14d2','c89b5f53ed801ac6b57a79a0787f501a5d3c43b1efff40780cab3db8e35a5f9f','ca3f6d29476fdd0403ea14235581cb9aa06ef49614b5f7436175095bb665a9c9','76b97b66c0693e65062c31a8f40c0a1bca683fa09586c202367e38326adb1b77','96ac78895ad6f5fcc3b02623d464877e0681bd5431e7750c494fd6af94de960d','9f8c472ae3816b6e268b93fdb0ade5197d2f1ee2d95c6fb31560fe88b280d81a'];
 const rows=productSkillIds.map((id,i)=>({id,version:productDraftVersion,digest:digests[i],active:true}));
 const profile={projectKey:'cv',role:'product',skills:[...productSkillIds],requestedCapabilities:[]};
 const registry={list:p=>p==='cv'?rows:[],approvePinnedDrafts:(p,items)=>{assert.equal(p,'cv');assert.deepEqual(items,rows.map(({active,...r})=>r));return {added:7};}};
 assert.equal(approveGameProductSkills(registry,'cv').added,7);
 assert.equal(gameProductRecruitmentReady(registry,'cv',profile),true);
 for(const p of [{...profile,projectKey:'other'},{...profile,requestedCapabilities:['terminal']},{...profile,skills:profile.skills.slice(1)}])assert.equal(gameProductRecruitmentReady(registry,'cv',p),false);
 rows[0].active=false;assert.equal(gameProductRecruitmentReady(registry,'cv',profile),false);
 rows[0].active=true;rows[0].digest='0'.repeat(64);assert.equal(gameProductRecruitmentReady(registry,'cv',profile),false);
});
