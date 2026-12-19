import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamMembers} from '../console/team-members.mjs';
import {openTeamWorkforceRequests} from '../console/team-workforce-requests.mjs';
import {openTeamOrganizationGraph} from '../console/team-organization-graph.mjs';
import {createTeamStaffingProvision} from '../console/team-staffing-provision.mjs';
test('approved hiring recovers from interruption after member creation',()=>{
 const members=openTeamMembers(':memory:'),staffing=openTeamWorkforceRequests(':memory:'),organization=openTeamOrganizationGraph(':memory:',{members});
 try{
 const lead=members.create('p',{name:'Lead',role:'lead'});
 const r=staffing.request('p',lead.id,{requestKey:'hire',role:'developer',count:2,reason:'more work'});
 staffing.decide('p',r.id,{approver:'owner',approve:true,maxMembers:3,currentMembers:1});
 const existing=members.create('p',{name:'developer '+r.id.slice(0,8)+'-1',role:'developer',provisionId:'hire-'+r.id+'-0'});
 const provision=createTeamStaffingProvision({staffing,members,organization});
 assert.equal(provision.run('p').length,2);
 assert.equal(staffing.slots('p',r.id)[0].member_id,existing.id);
 assert.equal(members.list('p').length,3);
 assert.equal(staffing.reserved('p'),0);
 assert.equal(organization.relationships('p',lead.id).subordinates.length,2);
 assert.deepEqual(provision.run('p'),[]);
 }finally{organization.close();staffing.close();members.close();}
});
test('owner-approved slots wait for a real Lead and provision under that Lead exactly once',()=>{
 const members=openTeamMembers(':memory:'),staffing=openTeamWorkforceRequests(':memory:'),organization=openTeamOrganizationGraph(':memory:',{members});
 try{
  const r=staffing.request('p','lab-owner',{requestKey:'approved',role:'qa',count:1,reason:'authorized QA slot'});
  staffing.decide('p',r.id,{approver:'owner',approve:true,maxMembers:3,currentMembers:0});
  const provision=createTeamStaffingProvision({staffing,members,organization});
  assert.deepEqual(provision.run('p'),[]);assert.equal(members.list('p').length,0);
  assert.equal(staffing.reserved('p'),1);
  const lead=members.create('p',{name:'Lead',role:'lead'});
  assert.equal(provision.run('p').length,1);
  assert.equal(organization.relationships('p',lead.id).subordinates.length,1);
  assert.deepEqual(provision.run('p'),[]);
  assert.equal(members.list('p').find(m=>m.role==='qa').state,'unbound');
 }finally{organization.close();staffing.close();members.close();}
});
test('scoped materialization leaves other approved requests reserved',()=>{
 const members=openTeamMembers(':memory:'),staffing=openTeamWorkforceRequests(':memory:'),organization=openTeamOrganizationGraph(':memory:',{members});
 try{
  const lead=members.create('p',{name:'Lead',role:'lead'});
  const one=staffing.request('p',lead.id,{requestKey:'one',role:'qa',count:1,reason:'qa'});
  const other=staffing.request('p',lead.id,{requestKey:'two',role:'devops',count:1,reason:'ops'});
  for(const r of [one,other])staffing.decide('p',r.id,{approver:'owner',approve:true,maxMembers:4,currentMembers:1});
  const provision=createTeamStaffingProvision({staffing,members,organization});
  assert.equal(provision.run('p',{requestId:one.id})[0].requestId,one.id);
  assert.equal(staffing.slots('p',other.id)[0].member_id,null);
  assert.deepEqual(provision.run('p',{requestId:one.id}),[]);
 }finally{organization.close();staffing.close();members.close();}
});
