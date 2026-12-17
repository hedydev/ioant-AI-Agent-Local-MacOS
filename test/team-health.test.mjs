import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {classifyMemberHealth} from '../console/team-health.mjs';
import {openTeamHealthStore} from '../console/team-health-store.mjs';

const member={id:'lead',project_key:'p',generation:2,session_key:'s',state:'working',updated_at:1000};
const input={member,warnAfterMs:100,escalateAfterMs:500};
test('timeout thresholds distinguish slow and unresponsive from provider limits',()=>{
 assert.equal(classifyMemberHealth({...input,now:1099}).state,'working');
 assert.equal(classifyMemberHealth({...input,now:1100}).state,'slow');
 const h=classifyMemberHealth({...input,now:1500});
 assert.equal(h.state,'unresponsive');assert.equal(h.freezeDispatch,true);
 assert.equal(h.evidence,'inferred_timeout');
 assert.equal(classifyMemberHealth({...input,now:1500,observation:{generation:2,providerState:'context_exhausted',providerVerified:true}}).state,'context_exhausted');
 assert.equal(classifyMemberHealth({...input,now:1500,observation:{generation:1,providerState:'usage_limited',providerVerified:true,lastResponseAt:1500}}).state,'unresponsive');
 assert.equal(classifyMemberHealth({...input,now:1500,observation:{generation:2,lastResponseAt:1499}}).state,'working');
});
test('health alerts deduplicate, persist and record recovery',async t=>{
 const root=await mkdtemp(join(tmpdir(),'openclaw-health-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const file=join(root,'health.sqlite');
 let store=openTeamHealthStore(file);
 try{
  const first=store.observe('p',{...input,now:1500});
  assert.ok(first.eventId);
  assert.equal(store.observe('p',{...input,now:1501}).eventId,null);
  assert.equal(store.pending('other').length,0);
  assert.equal(store.acknowledge('other',first.eventId).acknowledged,false);
  assert.throws(()=>store.observe('p',{...input,now:1499}),/stale_observation/);
 }finally{store.close();}
 store=openTeamHealthStore(file);
 try{
  assert.equal(store.pending('p').length,1);
  const recovery=store.observe('p',{...input,now:1502,observation:{generation:2,lastResponseAt:1502}});
  assert.ok(recovery.eventId);
  assert.equal(store.pending('p').length,2);
  assert.equal(store.acknowledge('p',recovery.eventId).acknowledged,true);
  assert.equal(store.pending('p').length,1);
 }finally{store.close();}
});
