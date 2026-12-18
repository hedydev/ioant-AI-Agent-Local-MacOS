import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveRoleCapabilities} from '../console/team-role-capabilities.mjs';
test('role capability intersection fails closed',()=>{
 const input={projectKey:'p',role:'developer',profile:{projectKey:'p',role:'developer',requestedCapabilities:['source.read','shell.execute','git.commit']},projectAllowed:['source.read','shell.execute'],taskAllowed:['source.read','git.commit'],sessionAllowed:['source.read','shell.execute']};
 assert.deepEqual(resolveRoleCapabilities(input),['source.read']);
 assert.deepEqual(resolveRoleCapabilities({...input,sessionAllowed:undefined}),[]);
 assert.deepEqual(resolveRoleCapabilities({...input,projectKey:'other'}),[]);
 assert.deepEqual(resolveRoleCapabilities({...input,role:'qa'}),[]);
});
