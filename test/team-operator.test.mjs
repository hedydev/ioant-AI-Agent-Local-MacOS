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
 assert.deepEqual(await execute('owner',{projectKey:'fixture',action:'board'}),{members:[{id:'dev'}],workspaces:[{id:'w'}]});
 await execute('owner',{projectKey:'fixture',action:'tick'});
 assert.equal(calls.length,1);
 await assert.rejects(execute('owner',{projectKey:'fixture',action:'reconcile',dispatchId:'d',receipt:null}),/invalid_recovery_receipt/);
 assert.equal((await execute('owner',{projectKey:'fixture',action:'reconcile',dispatchId:'d',receipt:{deliveryKey:'d'}})).state,'acknowledged');
});
