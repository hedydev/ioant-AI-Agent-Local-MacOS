import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamOperator} from '../console/team-operator.mjs';
test('operator boundary denies unauthorized actions and hides session and path',async()=>{
 const calls=[];
 const execute=createTeamOperator({authorize:async(p,s)=>p==='owner'&&s.projectKey==='fixture',service:{
  board:async()=>({members:[{id:'dev',session_key:'private'}],workspaces:[{id:'w',path:'/private'}]}),
  tick:async p=>{calls.push(p);return {ok:true};},
  reconcileAcknowledgment:async(...args)=>{calls.push(args);return {state:'acknowledged'};}
 }});
 await assert.rejects(execute('guest',{projectKey:'fixture',action:'tick'}),/operator_access_denied/);
 await assert.rejects(execute('owner',{projectKey:'other',action:'tick'}),/operator_access_denied/);
 await assert.rejects(execute('owner',{projectKey:'fixture',action:'tick',authorized:true}),/invalid_operator_action/);
 await assert.rejects(execute('owner',{projectKey:'fixture',action:'close'}),/invalid_operator_action/);
 const board=await execute('owner',{projectKey:'fixture',action:'board'});
 assert.deepEqual(board.workspaces,[{id:'w'}]);
 assert.deepEqual(board.members.map(m=>m.id),['dev']);
 assert.equal(board.members[0].chatBinding.state,'unknown');
 assert.equal(board.members[0].enrollmentStatus.state,'binding_uncertain');
 assert.equal(board.operatorControls.tick,true);
 assert.equal(board.projectChatBinding,null);
 assert.deepEqual(board.employeeScreenshotReviews,[]);
 assert.doesNotMatch(JSON.stringify(board),/session_key|private/);
 await execute('owner',{projectKey:'fixture',action:'tick'});
 assert.equal(calls.length,1);
 await assert.rejects(execute('owner',{projectKey:'fixture',action:'reconcile',dispatchId:'d',receipt:null}),/invalid_recovery_receipt/);
 assert.equal((await execute('owner',{projectKey:'fixture',action:'reconcile',dispatchId:'d',receipt:{deliveryKey:'d'}})).state,'acknowledged');
});

test('creation operator actions accept request identity only and enforce project authorization',async()=>{
 const calls=[],requestId='11111111-2222-3333-4444-555555555555';
 const service={listEmployeeChatCreations:async p=>{calls.push(p);return [];},reconcileEmployeeChatCreation:async(p,id)=>{calls.push([p,id]);return {state:'complete'};},prepareCreatedEmployeeChat:async(p,id)=>{calls.push([p,id]);return {state:'pending_verification'};}};
 const execute=createTeamOperator({service,authorize:async(principal,{projectKey})=>principal==='owner'&&projectKey==='fixture'});
 for(const action of ['reconcileEmployeeChatCreation','prepareCreatedEmployeeChat']){
  const input={projectKey:'fixture',action,requestId};
  await assert.rejects(execute('guest',input),/operator_access_denied/);
  await assert.rejects(execute('owner',{...input,projectKey:'other'}),/operator_access_denied/);
  await assert.rejects(execute('owner',{...input,requestId:'invalid'}),/invalid_creation_request/);
  await assert.rejects(execute('owner',{...input,accountId:'spoof'}),/invalid_operator_action/);
  await execute('owner',input);
 }
 assert.deepEqual(calls,[['fixture',requestId],['fixture',requestId]]);
 assert.deepEqual(await execute('owner',{projectKey:'fixture',action:'listEmployeeChatCreations'}),[]);
});
