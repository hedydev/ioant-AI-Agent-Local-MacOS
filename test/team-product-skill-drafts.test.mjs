import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamSkillRegistry} from '../console/team-skill-registry.mjs';
import {inspectProductSkillDrafts,stageProductSkillDrafts} from '../console/team-product-skill-drafts.mjs';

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
