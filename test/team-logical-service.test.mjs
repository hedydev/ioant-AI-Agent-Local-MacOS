import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openTeamService} from '../console/team-service.mjs';
import {createTeamContextAdapter} from '../console/team-context-adapter.mjs';
test('custom project completes logical task without Git access',async()=>{
 const root=mkdtempSync(join(tmpdir(),'logical-service-')),projectKey='life';
 let service,gitCalls=0;const sent=[];
 const noGit=async()=>{gitCalls++;throw Error('unexpected_git');};
 try{
 service=openTeamService({dataRoot:join(root,'data'),workspaceRoot:join(root,'workspaces'),providers:new Map([['fixture',{
 capabilities:async()=>({authorized:true,supported:true,unattendedDispatch:true}),
 send:async({scope,session,deliveryKey,context})=>{sent.push({scope,context});return {deliveryKey,sessionId:session.sessionId,generation:scope.generation};},
 verifyReceipt:async()=>true
 }]]),adapters:{
 supportsLogicalEnvironment:true,policy:async p=>({authorized:p===projectKey}),
 resolveRepository:noGit,resolveBase:noGit,verifyBinding:async()=>true,
 resolveSession:async(s,stores)=>({verified:true,projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,sessionId:stores.members.get(s.projectKey,s.memberId).session_key,provider:'fixture'}),
 health:async(p,stores)=>stores.members.list(p).map(m=>({projectKey:p,memberId:m.id,generation:m.generation,state:m.state,freezeDispatch:false})),
 acquireLeases:async(s,stores,w)=>({dispatchId:w.dispatchId}),verifyLeases:async(s,g)=>g.dispatchId===s.dispatchId,
 buildContext:createTeamContextAdapter({resolveContextInputs:async(s,l)=>({workspace:l.workspace})}),
 verifyTaskEvidence:async()=>true,withSettlementLock:async(p,id,fn)=>fn(),verifyAcceptance:async()=>true,revokeTaskAccess:async()=>true
 }});
 await service.registerProjectType(projectKey,'life');
 await service.registerRole(projectKey,{role:'planner',label:'Planner'});
 await service.registerSkill(projectKey,{id:'planning',version:'1',content:'Plan carefully'});
 await service.approveSkill(projectKey,{id:'planning',version:'1'});
 await service.saveRoleProfile(projectKey,'planner',{responsibilities:'Plan',skills:['planning']});
 const m=await service.createMember(projectKey,{name:'Planner',role:'planner'});
 await service.bindMember(projectKey,{memberId:m.id,sessionKey:'fixture-session',expectedGeneration:0});
 const t=await service.createTask(projectKey,{title:'Plan',requirements:'Research',acceptance:['Report'],requiredRole:'planner'});
 await service.tick(projectKey);
 const board=await service.board(projectKey),d=board.dispatches[0];
 assert.equal(sent.length,1);assert.equal(d.state,'acknowledged');assert.equal(board.workspaces.length,0);
 assert.equal(sent[0].context.data.roleSkills[0].content,'Plan carefully');
 for(const [i,type] of ['task.execution_started','task.review_ready','task.accepted'].entries())service.stores.events.publish({projectKey,eventKey:'logical-'+i,type,payload:{taskId:t.id,taskRevision:2+i,memberId:m.id,dispatchId:d.id,generation:d.generation,evidenceId:'receipt-'+i}});
 await service.tick(projectKey);
 assert.equal(service.stores.tasks.get(projectKey,t.id).state,'completed');
 assert.equal(service.stores.dispatches.get(projectKey,d.id).state,'settled');
 assert.equal(service.stores.members.get(projectKey,m.id).state,'idle');
 assert.equal(gitCalls,0);
 }finally{if(service)await service.close();rmSync(root,{recursive:true,force:true});}
});
