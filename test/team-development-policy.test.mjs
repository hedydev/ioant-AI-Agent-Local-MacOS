import test from 'node:test';
import assert from 'node:assert/strict';
import {employeeDevelopmentPolicy,DEVELOPMENT_POLICY_REVISION} from '../console/team-development-policy.mjs';
import {openTeamOnboardingStore} from '../console/team-onboarding-store.mjs';
test('default employee policy is Instant-first with explicit escalation approval',()=>{
 const p=employeeDevelopmentPolicy();
 assert.equal(p.preferredModelMode,'instant');
 assert.equal(p.automaticModelEscalation,false);
 assert.equal(p.escalationRequires,'product_owner_approval');
 assert.equal(p.verificationRequired,true);
 assert.equal(p.revision,DEVELOPMENT_POLICY_REVISION);
 assert.equal(p.knowledgeReference.repository,'hedydev/hero-skills');
 assert.equal(p.knowledgeReference.path,'ai-models/INSTANT_DEVELOPMENT.md');
 assert.match(p.knowledgeReference.revision,/^[a-f0-9]{40}$/);
 assert.ok(p.rules.some(rule=>rule.includes('not merely a task relay')));
 assert.equal(p.revision,3);
 assert.equal(p.knowledgeReference.revision,'481d2160c7c9e45b1b9fc8232bcf0a467c82b684');
 assert.ok(p.rules.some(rule=>rule.includes('execute the next authorized implementation slice')));
 assert.ok(p.rules.some(rule=>rule.includes('split it again')));
 assert.ok(p.rules.some(rule=>rule.includes('label unavailable verification explicitly')));
 p.knowledgeReference.path='changed';
 assert.equal(employeeDevelopmentPolicy().knowledgeReference.path,'ai-models/INSTANT_DEVELOPMENT.md');
 p.rules.length=0;
 assert.ok(employeeDevelopmentPolicy().rules.length>0);
});
test('onboarding requires acknowledgement of current policy',()=>{
 const s=openTeamOnboardingStore(':memory:');
 try{const info={projectKey:'p',memberId:'m',generation:1,profileRevision:1},digest='a'.repeat(64);
 s.issue(info,digest);assert.equal(s.ready('p','m',1,1),false);
 s.acknowledge(info,digest);assert.equal(s.ready('p','m',1,1),true);
 s.issue(info,'b'.repeat(64));assert.equal(s.ready('p','m',1,1),false);
 }finally{s.close();}
});
