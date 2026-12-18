import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamWorkforceRequests} from '../console/team-workforce-requests.mjs';
test('approved staffing reserves headcount across pending requests',()=>{
 const s=openTeamWorkforceRequests(':memory:');
 try{
 const input={requestKey:'a',role:'developer',count:2,reason:'Complex module'};
 const a=s.request('p','lead',input);
 assert.equal(s.request('p','lead',input).id,a.id);
 assert.throws(()=>s.request('p','lead',{...input,role:'lead'}),/invalid/);
 const b=s.request('p','lead',{...input,requestKey:'b'});
 s.decide('p',a.id,{approver:'owner',approve:true,maxMembers:5,currentMembers:2});
 assert.equal(s.slots('p',a.id).length,2);
 assert.throws(()=>s.decide('p',b.id,{approver:'owner',approve:true,maxMembers:5,currentMembers:2}),/capacity/);
 }finally{s.close();}
});
