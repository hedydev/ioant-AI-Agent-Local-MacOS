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
