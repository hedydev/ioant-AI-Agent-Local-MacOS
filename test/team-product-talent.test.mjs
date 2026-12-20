import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamTalentCatalog} from '../console/team-talent-catalog.mjs';
import {assertRecruitableRole} from '../console/team-product-talent.mjs';
import {createTeamStaffingProvision} from '../console/team-staffing-provision.mjs';

test('product is a consultable talent with specialties, not enrolled skills or permissions',t=>{
 const catalog=openTeamTalentCatalog(':memory:');t.after(()=>catalog.close());
 const product=catalog.get('product');
 assert.equal(product.label,'产品');assert.equal(product.recruitment,'consultation_only');
 assert.deepEqual(product.specialties.map(s=>s.id),['game-design','narrative','balance','level-design','playtest','interaction','content-config']);
 assert.ok(product.specialties.every(s=>s.draft.status==='draft'&&s.draft.id==='product-'+s.id&&/^[a-f0-9]{40}$/.test(s.draft.revision)));
 assert.deepEqual(product.skills,[]);assert.deepEqual(product.requestedCapabilities,[]);
 assert.equal(catalog.list().filter(x=>x.role==='product').length,1);
 assert.ok(catalog.listTeams().every(x=>x.slots.every(s=>s.role!=='product')));
 assert.throws(()=>assertRecruitableRole(product.role),/consultation_only/);
 assert.doesNotThrow(()=>assertRecruitableRole('developer'));
});

test('staffing background does not create a consult-only product from a stale approval',()=>{
 const provision=createTeamStaffingProvision({staffing:{list:()=>[{id:'existing',role:'product',state:'approved'}]},
  members:{list:()=>{throw Error('must not start provisioning');}},organization:{},canProvision:role=>role!=='product'});
 assert.deepEqual(provision.run('lab'),[]);
});
