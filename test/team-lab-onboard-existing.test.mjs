import test from 'node:test';
import assert from 'node:assert/strict';
import {runExistingOnboarding} from '../scripts/ai-team-lab-onboard-existing.mjs';
import {onboardingMarkerMatches} from '../console/team-chatdock-enrollment-transport.mjs';

const employees=['A','B','C'].map(actor=>({actor}));
test('onboarding starts once, stops on ambiguity and resumes by checking before any next send',async()=>{
 const attempted=[],states=new Map(),ready=()=>({ready:true,phase:'ready'}),pending=()=>({ready:false,phase:'reconciliation_required'});
 const reconcile=async e=>{if(!states.has(e.actor))throw Error('employee_initialization_receipt_missing');return states.get(e.actor);};
 const start=async e=>{attempted.push(e.actor);const result=e.actor==='C'?pending():ready();states.set(e.actor,result);return result;};
 const input={reconcile,start,allowSend:true,maxWaitMs:0};
 assert.deepEqual(await runExistingOnboarding(employees,input),[{actor:'C',state:'reconciliation_required',ready:false}]);
 assert.deepEqual(attempted,['C']);
 const only=await runExistingOnboarding(employees,{...input,allowSend:false});
 assert.deepEqual(only.map(x=>x.state),['reconciliation_required','not_started','not_started']);
 assert.deepEqual(attempted,['C']);
 states.set('C',ready());
 const done=await runExistingOnboarding(employees,input);
 assert.deepEqual(done.map(x=>[x.actor,x.ready]),[['C',true],['B',true],['A',true]]);
 assert.deepEqual(attempted,['C','B','A']);
});
test('exact native onboarding receipt can be wrapped, but free text is never accepted',()=>{
 const marker='ACK-ONBOARDING operation digest';
 assert.equal(onboardingMarkerMatches(marker,marker),true);
 assert.equal(onboardingMarkerMatches('<escape> '+marker+' </escape>',marker),true);
 assert.equal(onboardingMarkerMatches('Done: '+marker,marker),false);
 assert.equal(onboardingMarkerMatches('<escape>'+marker+'</escape> extra',marker),false);
});
