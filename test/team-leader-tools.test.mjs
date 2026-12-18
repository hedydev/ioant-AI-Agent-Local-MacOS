import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamLeaderTools} from '../console/team-leader-tools.mjs';
import {openTeamProductRequests} from '../console/team-product-requests.mjs';
test('leader tools deny stale identities, nonleaders and foreign projects',async()=>{
 const requests=openTeamProductRequests(':memory:');
 const identity={verified:true,projectKey:'alpha',memberId:'lead1',generation:2,sessionKey:'s'};
 const m={role:'lead',generation:2,session_key:'s',state:'idle'};
 const tools=createTeamLeaderTools({members:{get:()=>m},requests,resolveIdentity:async p=>p,authorizeProject:async p=>p==='alpha'});
 try{
  const r=requests.create('alpha','Feature');requests.create('beta','Private');
  const list=()=>tools.call('openclaw_team_product_requests',{},identity);
  assert.equal((await list()).length,1);
  await assert.rejects(tools.call('openclaw_team_product_requests',{}, {...identity,generation:1}),/denied/);
  await assert.rejects(tools.call('openclaw_team_product_requests',{}, {...identity,projectKey:'beta'}),/denied/);
  m.role='developer';await assert.rejects(list(),/denied/);m.role='lead';
  const p=await tools.call('openclaw_team_propose_plan',{id:r.id,expectedRevision:1,proposal:'Plan',plans:[{title:'Build',requirements:'Implement',acceptance:['Pass']}]},identity);
  assert.equal(p.state,'proposed');
  assert.equal(requests.get('alpha',r.id).state,'proposed');
 }finally{requests.close();}
});
