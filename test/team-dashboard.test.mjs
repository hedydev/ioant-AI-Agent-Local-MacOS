import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamOperator} from '../console/team-operator.mjs';
test('dashboard only exposes authorized projects and safe fields',async()=>{
 const calls=[];
 const service={listProjects:()=>['a','b','c'].map(projectKey=>({projectKey,type:'development'})),board:async p=>{calls.push(p);if(p==='c')throw Error('private failure');return {members:[{name:'Dev',role:'developer',state:'working',session_key:'secret'}],tasks:[{title:'Task',state:'running',requirements:'private'}],staffingRequests:[{state:'pending'}],recoveryRequired:[{}]};}};
 const execute=createTeamOperator({service,authorize:async(_,s)=>s.projectKey!=='b',projectLabels:new Map([['a','Alpha']])});
 const result=await execute({}, {action:'dashboard'});
 assert.deepEqual(calls,['a','c']);
 assert.equal(result.projects[0].label,'Alpha');
 assert.deepEqual(result.projects[0].attention,{staffing:1,recovery:1,proposals:0,acceptance:0,reportWork:0,productBlocked:0,enrollment:0});
 assert.equal(result.projects[1].unavailable,true);
 assert.doesNotMatch(JSON.stringify(result),/secret|private/);
 await assert.rejects(execute({}, {action:'dashboard',projectKey:'a'}),/invalid_operator_action/);
});
