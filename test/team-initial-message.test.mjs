import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTeamInitialMessage} from '../console/team-initial-message.mjs';
import {employeeDevelopmentPolicy} from '../console/team-development-policy.mjs';
const employee={projectKey:'p',memberId:'m',name:'Developer 1',role:'developer'};
test('initial message is deterministic and includes current pinned policy',()=>{
 const message=buildTeamInitialMessage(employee);
 const policy=employeeDevelopmentPolicy();
 assert.equal(message,buildTeamInitialMessage(employee));
 assert.ok(message.includes(JSON.stringify(employee)));
 assert.ok(message.includes(policy.knowledgeReference.revision));
 assert.ok(message.includes('Development policy revision: '+policy.revision));
 assert.ok(message.includes('authenticated onboarding'));
 assert.notEqual(message,buildTeamInitialMessage({...employee,memberId:'other'}));
});
test('invalid employee identity is rejected before message creation',()=>{
 for(const name of ['', 'x\ny', 'x'.repeat(257),null])assert.throws(()=>buildTeamInitialMessage({...employee,name}),/invalid_employee_initial_name/);
 assert.throws(()=>buildTeamInitialMessage(),/invalid_employee_initial_projectKey/);
});
