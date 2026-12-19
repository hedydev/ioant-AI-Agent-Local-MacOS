import test from 'node:test';
import assert from 'node:assert/strict';
import {selectLabDevelopers,runExistingOnboarding} from '../scripts/ai-team-lab-onboard-existing.mjs';
const employees=[
 {actor:'C',id:'lab-lead',role:'lead'},
 {actor:'A',id:'lab-developer-a',role:'developer'},
 {actor:'B',id:'lab-developer-b',role:'developer'}
];
test('verified Lead is required and cannot become a send target',()=>{
 assert.throws(()=>selectLabDevelopers(employees,{onboardingCurrent:[]}),/LAB_LEAD_RECEIPT_REQUIRED/);
 assert.throws(()=>selectLabDevelopers([...employees.slice(0,2),{...employees[2],role:'lead'}],{onboardingCurrent:['C']}),/SCOPE_UNVERIFIED/);
 assert.deepEqual(selectLabDevelopers(employees,{onboardingCurrent:['C']}).map(x=>x.actor),['A','B']);
});
test('B settles before A and a request already started is not repeated',async()=>{
 const steps=[],started=new Set(['B']);
 const result=await runExistingOnboarding(selectLabDevelopers(employees,{onboardingCurrent:['C']}),{
  allowSend:true,
  reconcile:async e=>{steps.push('read '+e.actor);if(!started.has(e.actor))throw Error('employee_initialization_receipt_missing');return {ready:true};},
  start:async e=>{steps.push('send '+e.actor);started.add(e.actor);return {ready:true};}
 });
 assert.deepEqual(steps,['read B','read A','send A']);
 assert.equal(result.every(x=>x.ready),true);
});
