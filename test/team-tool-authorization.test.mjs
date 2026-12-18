import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamToolAuthorization} from '../console/team-tool-authorization.mjs';
test('tool access requires live identity, acknowledged dispatch and active workspace',async()=>{
 const scope={projectKey:'p',memberId:'m',generation:2,dispatchId:'d',workspaceId:'w'};
 const m={state:'working',generation:2,dispatch_id:'d',task_id:'t'};
 const d={state:'acknowledged',member_id:'m',generation:2,task_id:'t'};
 const w={state:'active',task_id:'t',path:'/fixture'};
 const authorize=createTeamToolAuthorization({members:{get:()=>m},dispatches:{get:()=>d},workspaces:{assertOwner:()=>{if(w.state!=='active')throw Error('workspace_access_denied');return w;}},verifyPrincipal:async(p,s)=>p==='trusted'&&s.projectKey==='p'&&s.generation===2});
 assert.equal((await authorize('trusted',scope)).taskId,'t');
 await assert.rejects(authorize('guest',scope),/principal_unverified/);
 await assert.rejects(authorize('trusted',{...scope,generation:1}),/principal_unverified/);
 await assert.rejects(authorize('trusted',{...scope,projectKey:'other'}),/principal_unverified/);
 d.state='uncertain';await assert.rejects(authorize('trusted',scope),/dispatch_not_authorized/);d.state='acknowledged';
 w.state='frozen';await assert.rejects(authorize('trusted',scope),/workspace_access_denied/);w.state='active';
 m.state='replacement_pending';await assert.rejects(authorize('trusted',scope),/dispatch_not_authorized/);
});
