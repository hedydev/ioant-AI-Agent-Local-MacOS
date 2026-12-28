import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamProductRequests} from '../console/team-product-requests.mjs';
test('product decisions require a current proposal and remain project scoped',()=>{
 const store=openTeamProductRequests(':memory:');
 try{
  const r=store.create('alpha','Implement feature');
  assert.equal(r.state,'submitted');
  assert.deepEqual(store.list('beta'),[]);
  assert.throws(()=>store.decide('alpha',r.id,{expectedRevision:1,approve:true}),/conflict/);
  const p=store.propose('alpha',r.id,{expectedRevision:1,proposal:'Plan A'});
  assert.equal(p.state,'proposed');
  assert.throws(()=>store.decide('beta',r.id,{expectedRevision:2,approve:true}),/conflict/);
  assert.throws(()=>store.decide('alpha',r.id,{expectedRevision:1,approve:true}),/conflict/);
  const revised=store.decide('alpha',r.id,{expectedRevision:2,approve:false});
  assert.equal(revised.state,'revision_requested');
  store.propose('alpha',r.id,{expectedRevision:3,proposal:'Plan B'});
  assert.equal(store.decide('alpha',r.id,{expectedRevision:4,approve:true}).state,'approved');
  assert.throws(()=>store.decide('alpha',r.id,{expectedRevision:5,approve:true}),/conflict/);
  assert.throws(()=>store.create('alpha',' '),/invalid/);
 }finally{store.close();}
});

test('explicit requirement intake has an idempotent project-scoped operation ID and never approves on save',()=>{
 const store=openTeamProductRequests(':memory:');
 try{
  const id='0d83a957-1b45-4dd6-b5aa-4c9a8b1a251f';
  const first=store.create('alpha','Scoped requirement',id);
  assert.equal(first.id,id);assert.equal(first.state,'submitted');
  assert.deepEqual(store.create('alpha','Scoped requirement',id),first);
  assert.equal(store.list('alpha').length,1);assert.throws(()=>store.create('alpha','changed requirement',id),/conflict/);
  const other=store.create('beta','Separate owner scope',id);assert.equal(other.state,'submitted');assert.equal(store.list('beta').length,1);
  assert.throws(()=>store.create('alpha','text','bad-id'),/invalid/);
  const proposed=store.propose('alpha',id,{expectedRevision:1,proposal:'Plan'});
  assert.equal(store.create('alpha','Scoped requirement',id).revision,proposed.revision);
  assert.equal(store.create('alpha','Scoped requirement',id).state,'proposed');
 }finally{store.close();}
});
