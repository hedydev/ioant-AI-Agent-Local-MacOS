import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {validateTeamPlan} from '../console/team-plan-tree.mjs';
import {openTeamService} from '../console/team-service.mjs';
import {openTeamProductRequests} from '../console/team-product-requests.mjs';
import {planTeamDispatch} from '../console/team-scheduler.mjs';
import {openTeamTaskPlan} from '../console/team-task-plan.mjs';
import {createConsoleServer} from '../console/http-server.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
import {openTeamOnboardingStore} from '../console/team-onboarding-store.mjs';
import {openTeamMembers} from '../console/team-members.mjs';

const scope='snake';
const task=(id,parentId,memberId,dependsOn=[])=>({id,parentId,memberId,dependsOn,kind:'task',
 title:id,requiredRole:'developer',requirements:'Use the agreed module interface.',acceptance:['Fixture test passes']});
const nodes=[
 {id:'implementation',title:'Implementation',kind:'phase'},
 {id:'modules',title:'Modules',kind:'group',parentId:'implementation'},
 task('logic','modules','alice'),task('ui','modules','bob'),
 {id:'integration',title:'Integration',kind:'phase'},task('merge','integration','alice',['logic','ui'])
];
test('keeps nested ownership separate from cross-phase prerequisites',()=>{
 const out=validateTeamPlan(nodes);
 assert.equal(out.find(n=>n.id==='merge').parentId,'integration');
 assert.deepEqual(out.find(n=>n.id==='merge').dependsOn,['logic','ui']);
 assert.equal(out.find(n=>n.id==='logic').parentId,'modules');
});
test('rejects structural cycles, executable containers, and cyclic or container dependencies',()=>{
 assert.throws(()=>validateTeamPlan(nodes.map(n=>n.id==='modules'?{...n,parentId:'modules'}:n)),/plan_parent_cycle/);
 assert.throws(()=>validateTeamPlan(nodes.map(n=>n.id==='integration'?{...n,memberId:'alice'}:n)),/plan_container_not_executable/);
 assert.throws(()=>validateTeamPlan(nodes.map(n=>n.id==='merge'?{...n,dependsOn:['modules']}:n)),/invalid_plan_dependency/);
 assert.throws(()=>validateTeamPlan(nodes.map(n=>n.id==='logic'?{...n,dependsOn:['merge']}:n)),/plan_dependency_cycle/);
 assert.throws(()=>validateTeamPlan([...nodes,nodes[1]]),/duplicate_plan_node/);
});
function fixture(t,{invitationTransport,allowPlanInvitations=false,allowHierarchicalPlanExecution=false,hierarchicalPhaseScope,preparePhaseBranch,deliveryScope,deliveryPipeline,intervalMs}={}){
 const root=mkdtempSync(join(tmpdir(),'team-plan-'));
 const dataRoot=join(root,'data'), workspaceRoot=join(root,'workspaces');
 const denied=async()=>{throw Error('provider_disabled');};
 const open=()=>openTeamService({dataRoot,workspaceRoot,providers:new Map(),intervalMs,
  adapters:{preparePhaseBranch,deliveryPipeline,planReviewTransport:invitationTransport,policy:async p=>({authorized:p===scope,paused:true,allowPlanInvitations,allowHierarchicalPlanExecution,hierarchicalPhaseScope,deliveryScope}),resolveSession:denied,resolveRepository:denied,
   resolveBase:denied,acquireLeases:denied,verifyLeases:denied,buildContext:denied,health:async()=>[],
   verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied}});
 let service=open();
 const members=openTeamMembers(join(dataRoot,'members.sqlite'));
 const requests=openTeamProductRequests(join(dataRoot,'product-requests.sqlite'));
 t.after(async()=>{await service.close();members.close();requests.close();rmSync(root,{recursive:true,force:true});});
 const add=(id,role)=>{
  members.create(scope,{name:id,role,provisionId:id});
  return members.bind(scope,id,{sessionKey:id+'-session',expectedGeneration:0});
 };
 const lead=add('lead','lead'),alice=add('alice','developer'),bob=add('bob','developer'),eve=add('eve','developer');
 if(invitationTransport){
  const onboarding=openTeamOnboardingStore(join(dataRoot,'onboarding-receipts.sqlite'));
  for(const m of [lead,alice,bob]){
   const identity={projectKey:scope,memberId:m.id,generation:m.generation,profileRevision:0};
   onboarding.issue(identity,'a'.repeat(64));onboarding.acknowledge(identity,'a'.repeat(64));
  }
  onboarding.close();
 }
 const request=requests.create(scope,'Snake game');
 const at={id:request.id,requestRevision:3};
 const ownerApprove=async()=>{
  requests.propose(scope,request.id,{expectedRevision:1,proposal:'Discuss a small Snake prototype'});
  await service.decideProductRequest(scope,request.id,{expectedRevision:2,approve:true});
 };
 const context={route:{shared:false},binding:{projectKey:scope}};
 const tools=m=>service.createBoundDevelopmentTools({identity:{projectKey:scope,memberId:m.id,sessionKey:m.session_key,generation:m.generation},
  verifyBinding:async()=>true,authorizePath:async()=>false});
 const call=(m,op,args,ctx=context)=>tools(m).call('openclaw_team_plan_'+op,{...at,...args},ctx);
 const propose=(expectedVersion=0)=>call(lead,'propose',{expectedVersion,nodes});
 const feedback=(m,nodeId,decision='accept',version=1,note='')=>call(m,'feedback',{nodeId,version,decision,note});
 return {at,ownerApprove,call,propose,feedback,alice,bob,lead,eve,members,dataRoot,board:()=>service.board(scope),service:()=>service,
  restart:async()=>{await service.close();service=open();}};
}
test('bound production tools enforce owner approval, authorship, and a complete acceptance round',async t=>{
 const f=fixture(t);
 await assert.rejects(f.propose(),/approved_request_required/);
 await f.ownerApprove();
 await assert.rejects(f.call(f.alice,'propose',{expectedVersion:0,nodes}),/plan_access_denied/);
 await assert.rejects(f.call(f.lead,'propose',{expectedVersion:0,nodes},{route:{shared:true},binding:{projectKey:scope}}),/plan_access_denied/);
 await assert.rejects(f.call(f.lead,'propose',{expectedVersion:0,nodes},{route:{shared:false},binding:{projectKey:'other'}}),/plan_access_denied/);
 assert.equal((await f.propose()).version,1);
 await assert.rejects(f.call(f.eve,'read',{}),/plan_access_denied/);
 await assert.rejects(f.feedback(f.alice,'ui'),/plan_feedback_not_assigned/);
 await assert.rejects(f.call(f.alice,'feedback',{version:1,nodeId:'logic',decision:'accept',memberId:'bob'}),/invalid_plan_arguments/);
 await assert.rejects(f.call(f.lead,'finalize',{version:1}),/plan_feedback_required/);
 await f.feedback(f.alice,'logic','split',1,'Separate rules from state.');
 assert.equal((await f.call(f.lead,'read',{})).feedback[0].note,'Separate rules from state.');
 assert.deepEqual((await f.call(f.bob,'read',{})).feedback,[]);
 assert.equal((await f.board()).taskPlanReviews[0].feedback[0].note,undefined);
 await assert.rejects(f.call(f.lead,'finalize',{version:1}),/plan_feedback_required/);
 const revised=nodes.map(n=>n.id==='logic'?{...n,requirements:'Separate rules from the state module.'}:n);
 assert.equal((await f.call(f.lead,'propose',{expectedVersion:1,nodes:revised})).version,2);
 await assert.rejects(f.feedback(f.alice,'logic'),/plan_version_conflict/);
 await f.feedback(f.alice,'logic','accept',2);
 await f.feedback(f.bob,'ui','accept',2);
 await f.feedback(f.alice,'merge','accept',2);
 const final=await f.call(f.lead,'finalize',{version:2});
 assert.equal(final.state,'finalized');
 await f.restart();
 assert.equal((await f.call(f.lead,'read',{})).state,'finalized');
 await assert.rejects(f.call(f.lead,'propose',{expectedVersion:2,nodes}),/plan_version_conflict/);
 await assert.rejects(f.feedback(f.alice,'logic','blocked',2,'Late response'),/plan_version_conflict/);
 const board=await f.board();
 assert.equal(board.tasks.length,0);
 assert.equal(board.dispatches.length,0);
 assert.equal(board.taskPlanReviews[0].feedback.length,3);
 assert.ok(board.recentBehavior.some(e=>e.toolName==='openclaw_team_plan_finalize'));
});
test('room shows the real outstanding assignee decisions with no implicit QA requirement',async t=>{
 const f=fixture(t);
 await f.ownerApprove();
 const scoped=[...nodes,{...task('architecture','implementation','lead'),requiredRole:'lead'}];
 await f.call(f.lead,'propose',{expectedVersion:0,nodes:scoped});
 await f.feedback(f.alice,'logic');
 await f.feedback(f.alice,'merge');
 await f.feedback(f.bob,'ui');
 let room=await f.service().readPlanRoom(scope,f.at);
 assert.deepEqual(room.assignmentReview.filter(r=>r.state!=='accepted').map(r=>[r.role,r.nodeId,r.state]),
  [['lead','architecture','awaiting_feedback']]);
 await f.feedback(f.lead,'architecture');
 room=await f.service().readPlanRoom(scope,f.at);
 assert.equal(room.assignmentReview.every(r=>r.state==='accepted'),true);
 f.members.bind(scope,'bob',{sessionKey:'bob-rebound',expectedGeneration:f.bob.generation});
 room=await f.service().readPlanRoom(scope,f.at);
 assert.equal(room.assignmentReview.find(r=>r.nodeId==='ui').state,'assignee_changed');
});
test('stop finalization when a member rebinds, even after all feedback',async t=>{
 const f=fixture(t);
 await f.ownerApprove();await f.propose();
 await f.feedback(f.alice,'logic');await f.feedback(f.alice,'merge');await f.feedback(f.bob,'ui');
 const next=f.members.bind(scope,'bob',{sessionKey:'new-bob-session',expectedGeneration:f.bob.generation});
 await assert.rejects(f.call(f.lead,'finalize',{version:1}),/plan_assignee_changed/);
 await assert.rejects(f.feedback(next,'ui'),/plan_feedback_not_assigned/);
 await assert.rejects(f.feedback(f.bob,'ui'),/plan_access_denied/);
 assert.equal((await f.propose(1)).version,2);
 await f.feedback(next,'ui','accept',2);
 await assert.rejects(f.call(f.lead,'finalize',{version:2}),/plan_feedback_required/);
});

test('project IM owner endpoint and employee tools share a real durable group without dispatch',async t=>{
 const f=fixture(t);
 await f.ownerApprove();await f.propose();
 const auth={kind:'owner'};
 const execute=createTeamOperator({service:f.service(),authorize:async(p,{projectKey})=>p===auth&&projectKey===scope});
 const denied=()=>execute({}, {action:'listPlanRooms',projectKey:scope});
 await assert.rejects(denied(),/operator_access_denied/);
 await assert.rejects(execute(auth,{action:'listPlanRooms',projectKey:'foreign'}),/operator_access_denied/);
 const {server,token}=createConsoleServer({diagnostics:{record(){}}},{team:true,teamOperator:r=>execute(auth,r)});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port;
 const http=(action,request={},authToken=token)=>fetch(origin+'/api/team/operator',{method:'POST',headers:{
  origin,'x-console-token':authToken,'content-type':'application/json'
 },body:JSON.stringify({action,projectKey:scope,...request})});
 const send=async(action,args)=>{const r=await http(action,args);assert.equal(r.status,200);return r.json();};
 const html=await fetch(origin+'/autonomous');
 assert.match(await html.text(),/planRoomThread/);
 const js=await fetch(origin+'/team-plan-room-ui.js');
 assert.equal(js.status,200);assert.match(await js.text(),/createPlanRoomView/);
 assert.equal((await http('listPlanRooms',{},'invalid')).status,403);
 const rooms=await send('listPlanRooms');
 assert.equal(rooms[0].requestId,f.at.id);
 const scope1={...f.at,version:1};
 const sent={...scope1,messageId:'owner-msg',body:'先约定接口，再并行做模块。'};
 const post=await send('postPlanRoom',sent);
 assert.equal(post.sender.role,'owner');
 assert.deepEqual(await send('postPlanRoom',sent),post);
 assert.notEqual((await http('postPlanRoom',{...sent,sender:{role:'lead'}})).status,200);
 await assert.rejects(f.call(f.eve,'room_read',{}),/plan_access_denied/);
 await assert.rejects(f.call(f.eve,'room_post',{version:1,messageId:'bad',body:'fake'}),/plan_access_denied/);
 const a={version:1,messageId:'alice-msg',body:'我接受了（仅聊天，还未提交决定）'};
 const row=await f.call(f.alice,'room_post',a);
 assert.deepEqual(await f.call(f.alice,'room_post',a),row);
 await assert.rejects(f.call(f.alice,'room_post',{...a,body:'changed'}),/plan_room_message_conflict/);
 assert.equal((await f.call(f.bob,'room_read',{})).messages.length,2);
 await assert.rejects(f.call(f.lead,'finalize',{version:1}),/plan_feedback_required/);
 await f.feedback(f.alice,'logic','accept',1,'private feedback note');
 const room=await send('readPlanRoom',f.at);
 assert.equal(room.feedback[0].decision,'accept');assert.equal(room.feedback[0].note,undefined);
 assert.equal(room.messages[1].sender.id,'alice');
 await f.propose(1);
 await assert.rejects(f.call(f.alice,'room_post',a),/plan_version_conflict/);
 assert.deepEqual((await send('readPlanRoom',f.at)).messages,[]);
 await f.feedback(f.alice,'logic','accept',2);
 await f.feedback(f.alice,'merge','accept',2);
 await f.feedback(f.bob,'ui','accept',2);
 await f.call(f.lead,'finalize',{version:2});
 assert.equal((await send('readPlanRoom',f.at)).state,'finalized');
 assert.notEqual((await http('postPlanRoom',{...sent,version:2})).status,200);
 const board=await f.board();
 assert.equal(board.tasks.length,0);assert.equal(board.dispatches.length,0);
});

test('verified invitation is sent once, scoped to one employee, and ingests only exact task feedback',async t=>{
 let attempt=0,sent,receipt;
 const transport={ready:async()=>true,send:async s=>{attempt++;sent=s;},inspect:async()=>receipt};
 const f=fixture(t,{invitationTransport:transport,allowPlanInvitations:true});
 const args={...f.at,memberId:'alice',version:1};
 await assert.rejects(f.service().sendPlanInvitation(scope,args),/approved_request_required/);
 await f.ownerApprove();await f.propose();
 await assert.rejects(f.service().sendPlanInvitation(scope,{...args,memberId:'eve'}),/plan_feedback_not_assigned/);
 const job=await f.service().sendPlanInvitation(scope,args);
 assert.equal(job.state,'running');assert.equal(sent.sessionKey,'alice-session');
 assert.match(sent.text,/邀请发起：项目负责人/);assert.doesNotMatch(sent.text,/"nodeId":"ui"/);
 await f.restart();
 assert.equal((await f.service().sendPlanInvitation(scope,args)).invitationId,job.invitationId);
 assert.equal(attempt,1);
 const packet={...args,invitationId:job.invitationId};
 receipt={...sent,verified:true,sessionKey:'bob-session',reply:'{}'};
 assert.equal((await f.service().reconcilePlanInvitation(scope,packet)).state,'running');
 const reply={invitationId:job.invitationId,feedback:[
  {nodeId:'logic',decision:'accept',note:''},{nodeId:'merge',decision:'blocked',note:'等合并窗口'}
 ]};
 receipt={...sent,verified:true,reply:JSON.stringify(reply)};
 const verified=await f.service().reconcilePlanInvitation(scope,packet);
 assert.deepEqual([verified.state,verified.outcome,verified.count],['settled','imported',2]);
 const room=await f.service().readPlanRoom(scope,f.at);
 assert.deepEqual(room.feedback.map(r=>r.decision),['accept','blocked']);
 assert.equal(room.feedback[1].note,undefined);
 assert.equal((await f.board()).tasks.length,0);
 assert.equal((await f.board()).dispatches.length,0);
});
test('verified invitation pre-submit failure can be retried twice with fresh keys and preserved history',async t=>{
 let sent,receipt,attempt=0;
 const transport={ready:async()=>true,send:async s=>{attempt++;sent=s;},inspect:async()=>receipt};
 const f=fixture(t,{invitationTransport:transport,allowPlanInvitations:true});
 await f.ownerApprove();await f.propose();
 const args={...f.at,memberId:'alice',version:1};
 const ids=[];
 for(let i=0;i<3;i++){
  const job=await f.service().sendPlanInvitation(scope,args);
  ids.push(job.invitationId);
  assert.equal(job.state,'running');
  assert.equal((await f.service().sendPlanInvitation(scope,args)).invitationId,job.invitationId);
  receipt={...sent,verified:true,notSubmitted:true,sessionKey:'wrong-session'};
  assert.equal((await f.service().reconcilePlanInvitation(scope,{...args,invitationId:job.invitationId})).state,'running');
  receipt={...sent,verified:true,notSubmitted:true};
  const retired=await f.service().reconcilePlanInvitation(scope,{...args,invitationId:job.invitationId});
  assert.equal(retired.state,i===2?'retry_limit':'not_submitted');
  const room=await f.service().readPlanRoom(scope,f.at);
  assert.equal(room.invitations.find(x=>x.memberId==='alice').state,retired.state);
  assert.equal(room.feedback.length,0);
 }
 assert.equal(new Set(ids).size,3);
 assert.equal(attempt,3);
 assert.equal((await f.service().sendPlanInvitation(scope,args)).state,'retry_limit');
 assert.equal((await f.board()).tasks.length,0);
});
test('completed malformed invitation only permits a fresh explicit correction if no decisions exist',async t=>{
 let sent,receipt,attempt=0;
 const f=fixture(t,{invitationTransport:{ready:async()=>true,send:async s=>{attempt++;sent=s;},inspect:async()=>receipt},allowPlanInvitations:true});
 await f.ownerApprove();await f.propose();
 const args={...f.at,memberId:'alice',version:1};
 const first=await f.service().sendPlanInvitation(scope,args);
 const wrong={invitationId:randomUUID(),feedback:[{nodeId:'logic',decision:'accept',note:''},{nodeId:'merge',decision:'accept',note:''}]};
 receipt={...sent,verified:true,reply:JSON.stringify(wrong)};
 assert.equal((await f.service().reconcilePlanInvitation(scope,{...args,invitationId:first.invitationId})).outcome,'invalid_reply');
 let room=await f.service().readPlanRoom(scope,f.at);
 assert.equal(room.invitations.find(x=>x.memberId==='alice').state,'correction_ready');
 assert.equal(room.feedback.length,0);
 const corrected=await f.service().sendPlanInvitation(scope,args);
 assert.notEqual(corrected.invitationId,first.invitationId);
 assert.match(sent.text,/此前已完成的回复未形成有效反馈/);
 assert.equal((await f.service().sendPlanInvitation(scope,args)).invitationId,corrected.invitationId);
 receipt={...sent,verified:true,reply:JSON.stringify({...wrong,invitationId:corrected.invitationId})};
 assert.equal((await f.service().reconcilePlanInvitation(scope,{...args,invitationId:corrected.invitationId})).outcome,'imported');
 room=await f.service().readPlanRoom(scope,f.at);
 assert.equal(room.feedback.length,2);
 assert.equal(room.invitations.find(x=>x.memberId==='alice').state,'settled');
 assert.equal((await f.service().sendPlanInvitation(scope,args)).invitationId,corrected.invitationId);
 assert.equal(attempt,2);
 assert.equal((await f.board()).tasks.length,0);
});
test('correction is bounded; existing manual feedback blocks re-solicitation',async t=>{
 let sent,receipt,attempt=0;
 const f=fixture(t,{invitationTransport:{ready:async()=>true,send:async s=>{attempt++;sent=s;},inspect:async()=>receipt},allowPlanInvitations:true});
 await f.ownerApprove();await f.propose();
 const args={...f.at,memberId:'alice',version:1};
 for(let i=0;i<3;i++){
  const job=await f.service().sendPlanInvitation(scope,args);
  receipt={...sent,verified:true,reply:'not valid'};
  assert.equal((await f.service().reconcilePlanInvitation(scope,{...args,invitationId:job.invitationId})).outcome,'invalid_reply');
  const room=await f.service().readPlanRoom(scope,f.at);
  assert.equal(room.invitations.find(x=>x.memberId==='alice').state,i===2?'correction_limit':'correction_ready');
 }
 assert.equal((await f.service().sendPlanInvitation(scope,args)).state,'correction_limit');assert.equal(attempt,3);
 const bob={...args,memberId:'bob'};
 const job=await f.service().sendPlanInvitation(scope,bob);
 receipt={...sent,verified:true,reply:'not valid'};
 assert.equal((await f.service().reconcilePlanInvitation(scope,{...bob,invitationId:job.invitationId})).outcome,'invalid_reply');
 await f.feedback(f.bob,'ui');
 assert.equal((await f.service().sendPlanInvitation(scope,bob)).invitationId,job.invitationId);
 assert.equal(attempt,4);
});
test('blocked configuration will not send, and ambiguous stale invite never writes into new plan',async t=>{
 const locked=fixture(t);await locked.ownerApprove();await locked.propose();
 await assert.rejects(locked.service().sendPlanInvitation(scope,{...locked.at,memberId:'alice',version:1}),/plan_invitation_disabled/);
 let attempt=0,receipt,sent;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:{ready:async()=>true,send:async s=>{
  attempt++;sent=s;throw Error('ambiguous');
 },inspect:async()=>receipt}});
 await f.ownerApprove();await f.propose();
 const args={...f.at,memberId:'bob',version:1};
 const job=await f.service().sendPlanInvitation(scope,args);
 assert.equal(job.state,'uncertain');
 assert.equal((await f.service().sendPlanInvitation(scope,args)).state,'uncertain');
 assert.equal(attempt,1);
 await f.propose(1);
 const room=await f.service().readPlanRoom(scope,f.at);
 assert.equal(room.recovery[0].invitationId,job.invitationId);
 receipt={...sent,verified:true,reply:JSON.stringify({invitationId:job.invitationId,feedback:[{nodeId:'ui',decision:'accept',note:''}]})};
 const r=await f.service().reconcilePlanInvitation(scope,{...args,invitationId:job.invitationId});
 assert.deepEqual([r.state,r.outcome],['settled','stale_plan']);
 assert.deepEqual((await f.service().readPlanRoom(scope,f.at)).feedback,[]);
});
test('formal work chat asks Lead to review only their assignments and does not finalize or dispatch',async t=>{
 let sent,receipt,posts=0;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:{
  ready:async()=>true,send:async s=>{sent=s;posts++;},inspect:async()=>receipt
 }});
 await f.ownerApprove();
 const assigned=[...nodes,{...task('architecture','implementation','lead'),requiredRole:'lead'}];
 await f.call(f.lead,'propose',{expectedVersion:0,nodes:assigned});
 for(const [m,id] of [[f.alice,'logic'],[f.alice,'merge'],[f.bob,'ui']])await f.feedback(m,id);
 const execute=createTeamOperator({service:f.service(),authorize:async(principal,request)=>principal.kind==='local-console'&&request.projectKey===scope});
 const {server,token}=createConsoleServer({diagnostics:{record(){}}},{team:true,teamOperator:r=>execute({kind:'local-console'},r)});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port;
 const post=async(action,params)=>{
  const r=await fetch(origin+'/api/team/operator',{method:'POST',headers:{origin,'content-type':'application/json','x-console-token':token},
   body:JSON.stringify({projectKey:scope,action,...params}),signal:AbortSignal.timeout(2500)});
  assert.equal(r.status,200);
  return r.json();
 };
 const before=await post('readPlanRoom',f.at);
 assert.deepEqual(before.assignmentReview.filter(r=>r.state!=='accepted').map(r=>r.nodeId),['architecture']);
 const args={...f.at,memberId:f.lead.id,version:1};
 const invite=await post('sendPlanInvitation',args);
 assert.equal(invite.state,'running');
 assert.equal(sent.sessionKey,f.lead.session_key);
 assert.match(sent.text,/"nodeId":"architecture"/);
 assert.doesNotMatch(sent.text,/"nodeId":"(?:logic|ui|merge)"/);
 assert.equal((await post('sendPlanInvitation',args)).invitationId,invite.invitationId);
 assert.equal(posts,1);
 receipt={...sent,verified:true,reply:JSON.stringify({invitationId:invite.invitationId,
  feedback:[{nodeId:'architecture',decision:'accept',note:''}]})};
 const verified=await post('reconcilePlanInvitation',{...args,invitationId:invite.invitationId});
 assert.equal(verified.outcome,'imported');
 const after=await post('readPlanRoom',f.at);
 assert.equal(after.assignmentReview.every(r=>r.state==='accepted'),true);
 assert.equal(after.state,'discussion');
 assert.equal((await f.board()).tasks.length,0);
 assert.equal((await f.board()).dispatches.length,0);
});

test('Lead in a bound provider conversation can create only the initial reviewed draft',async t=>{
 let sent,receipt,calls=0;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:{
  ready:async()=>true,send:async scope=>{sent=scope;calls++;},inspect:async()=>receipt
 }});
 const args=f.at;
 await assert.rejects(f.service().sendLeadPlanDraft(scope,args),/approved_request_required/);
 await f.ownerApprove();
 const requested=await f.service().sendLeadPlanDraft(scope,args);
 assert.equal(requested.state,'running');
 assert.equal(sent.sessionKey,'lead-session');
 assert.match(sent.text,/Snake game/);assert.match(sent.text,/"role":"developer"/);
 assert.equal((await f.service().sendLeadPlanDraft(scope,args)).operationId,requested.operationId);
 assert.equal(calls,1);
 await f.restart();
 const job={...args,operationId:requested.operationId};
 receipt={...sent,verified:true,projectKey:'foreign',reply:'{}'};
 assert.equal((await f.service().reconcileLeadPlanDraft(scope,job)).state,'running');
 receipt={...sent,verified:true,reply:JSON.stringify({operationId:sent.operationId,kind:'plan',nodes})};
 const settled=await f.service().reconcileLeadPlanDraft(scope,job);
 assert.equal(settled.outcome,'draft_created');
 assert.equal((await f.service().reconcileLeadPlanDraft(scope,job)).outcome,'draft_created');
 const board=await f.board();
 assert.equal(board.leadPlanDrafts[0].outcome,'draft_created');
 assert.equal(board.taskPlanReviews[0].state,'discussion');
 assert.equal(board.taskPlanReviews[0].feedback.length,0);
 assert.deepEqual(board.tasks,[]);assert.deepEqual(board.dispatches,[]);
});
test('Lead draft reports missing personnel without materializing tasks or employees',async t=>{
 let sent;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:{
  ready:async()=>true,send:async s=>{sent=s;},inspect:async()=>({...sent,verified:true,
   reply:JSON.stringify({operationId:sent.operationId,kind:'blocked',reason:'缺一名测试'})})
 }});
 await f.ownerApprove();
 const attempt=await f.service().sendLeadPlanDraft(scope,f.at);
 const out=await f.service().reconcileLeadPlanDraft(scope,{...f.at,operationId:attempt.operationId});
 assert.equal(out.outcome,'blocked');assert.equal(out.reason,'缺一名测试');
 const board=await f.board();
 assert.equal(board.taskPlanReviews.length,0);assert.equal(board.tasks.length,0);
 assert.equal(board.members.length,4);assert.equal(board.staffingRequests.length,0);
});

test('Lead can revise the exact reviewed version without carrying acceptance into the new version',async t=>{
 let sent,calls=0;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:{
  ready:async()=>true,send:async s=>{sent=s;calls++;},inspect:async()=>({...sent,verified:true,
   reply:JSON.stringify({operationId:sent.operationId,kind:'plan',nodes})})
 }});
 await f.ownerApprove();await f.propose();
 const execute=createTeamOperator({service:f.service(),authorize:async()=>true});
 const via=(action,params={})=>execute({kind:'local-console'},{projectKey:scope,action,...f.at,expectedVersion:1,...params});
 await assert.rejects(via('sendLeadPlanDraft'),/lead_revision_feedback_required/);
 await f.feedback(f.alice,'logic','split',1,'Separate movement and collision.');
 await f.feedback(f.alice,'merge');await f.feedback(f.bob,'ui');
 const first=await via('sendLeadPlanDraft');
 assert.equal(first.state,'running');
 assert.match(sent.text,/"baseVersion":1/);assert.match(sent.text,/Separate movement and collision/);
 assert.equal((await via('sendLeadPlanDraft')).operationId,first.operationId);
 assert.equal(calls,1);
 const save=await via('reconcileLeadPlanDraft',{operationId:first.operationId});
 assert.equal(save.outcome,'draft_created');
 const room=await f.service().readPlanRoom(scope,f.at);
 assert.equal(room.version,2);assert.deepEqual(room.feedback,[]);
 assert.deepEqual((await f.board()).tasks,[]);assert.deepEqual((await f.board()).dispatches,[]);
});

test('protected revision retains exact unresolved tasks after three verified no-submit invitations',async t=>{
 let sent,receipt;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:{ready:async()=>true,send:async s=>{sent=s;},inspect:async()=>receipt}});
 await f.ownerApprove();await f.propose();
 await f.feedback(f.alice,'logic','split',1,'Split movement and collision');await f.feedback(f.alice,'merge');
 const args={...f.at,expectedVersion:1};
 await assert.rejects(f.service().sendLeadPlanDraft(scope,args),/lead_revision_feedback_required/);
 for(let i=0;i<3;i++){
  const invite={...f.at,memberId:'bob',version:1},job=await f.service().sendPlanInvitation(scope,invite);
  receipt={...sent,verified:true,notSubmitted:true};
  await f.service().reconcilePlanInvitation(scope,{...invite,invitationId:job.invitationId});
  if(i<2)await assert.rejects(f.service().sendLeadPlanDraft(scope,args),/lead_revision_feedback_required/);
 }
 const room=await f.service().readPlanRoom(scope,f.at);assert.equal(room.revisionPlanning.eligible,true);assert.equal(room.revisionPlanning.pendingCount,1);
 const job=await f.service().sendLeadPlanDraft(scope,args);
 assert.match(sent.text,/pendingFeedback/);assert.match(sent.text,/绝非接受/);
 receipt={...sent,verified:true,reply:JSON.stringify({operationId:job.operationId,kind:'plan',nodes})};
 assert.equal((await f.service().reconcileLeadPlanDraft(scope,{...args,operationId:job.operationId})).outcome,'draft_created');
 const next=await f.service().readPlanRoom(scope,f.at);assert.equal(next.version,2);assert.equal(next.feedback.length,0);assert.equal((await f.board()).tasks.length,0);
});
test('protected revision cannot remove missing assignee gate or weaken its acceptance',async t=>{
 let sent,receipt;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:{ready:async()=>true,send:async s=>{sent=s;},inspect:async()=>receipt}});
 await f.ownerApprove();await f.propose();
 await f.feedback(f.alice,'logic','split',1,'Split');await f.feedback(f.alice,'merge');
 for(let i=0;i<3;i++){const invite={...f.at,memberId:'bob',version:1},job=await f.service().sendPlanInvitation(scope,invite);receipt={...sent,verified:true,notSubmitted:true};await f.service().reconcilePlanInvitation(scope,{...invite,invitationId:job.invitationId});}
 const args={...f.at,expectedVersion:1},job=await f.service().sendLeadPlanDraft(scope,args);
 receipt={...sent,verified:true,reply:JSON.stringify({operationId:job.operationId,kind:'plan',nodes:nodes.map(n=>n.id==='ui'?{...n,acceptance:['Weakened']}:n)})};
 assert.equal((await f.service().reconcileLeadPlanDraft(scope,{...args,operationId:job.operationId})).outcome,'lead_revision_pending_task_changed');
 assert.equal((await f.service().readPlanRoom(scope,f.at)).version,1);assert.equal((await f.board()).tasks.length,0);
});
test('large split-only plan revision sends compact changes and preserves original gates and acceptance',async t=>{
 let sent,receipt;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:{ready:async()=>true,send:async s=>{sent=s;},inspect:async()=>receipt}});
 await f.ownerApprove();
 const oldTasks=Array.from({length:12},(_,i)=>task('slice'+i,'base','alice',i?['slice'+(i-1)]:[]));
 const big=[{id:'base',title:'Base',kind:'phase'},...oldTasks,task('gate','base','bob',['slice11']),task('release','base','alice',['gate'])];
 await f.call(f.lead,'propose',{expectedVersion:0,nodes:big});
 for(const n of oldTasks)await f.feedback(f.alice,n.id,'split',1,'Separate implementation and independent checks.');
 await f.feedback(f.alice,'release');
 for(let i=0;i<3;i++){const invite={...f.at,memberId:'bob',version:1},job=await f.service().sendPlanInvitation(scope,invite);receipt={...sent,verified:true,notSubmitted:true};await f.service().reconcilePlanInvitation(scope,{...invite,invitationId:job.invitationId});}
 const args={...f.at,expectedVersion:1},job=await f.service().sendLeadPlanDraft(scope,args);
 assert.match(sent.text,/split_patch/);assert.doesNotMatch(sent.text,/"previousPlan":/);
 assert(sent.text.length<22000);
 const steps=[{title:'Implementation',requirements:'Implement the unit',acceptance:['Unit works']},{title:'Check',requirements:'Check the unit',acceptance:['Check passes']}];
 receipt={...sent,verified:true,reply:JSON.stringify({operationId:job.operationId,kind:'split_patch',items:oldTasks.map(n=>({nodeId:n.id,steps}))})};
 assert.equal((await f.service().reconcileLeadPlanDraft(scope,{...args,operationId:job.operationId})).outcome,'draft_created');
 const plan=(await f.board()).taskPlanReviews[0],get=id=>plan.nodes.find(n=>n.id===id);
 assert.equal(plan.version,2);assert.equal(plan.nodes.length,big.length+12);assert.deepEqual(plan.feedback,[]);
 assert.deepEqual(get('gate').dependsOn,['slice11']);assert.deepEqual(get('release').dependsOn,['gate']);
 assert.deepEqual(get('slice11').dependsOn,['slice11-s1']);assert.deepEqual(get('slice11-s1').dependsOn,['slice10']);
 assert(get('slice11').acceptance.includes('Fixture test passes'));assert.deepEqual((await f.board()).tasks,[]);
});
test('few splits in an oversized plan use compact variable-step patch and preserve untouched tasks',async t=>{
 let sent,receipt;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:{ready:async()=>true,send:async s=>{sent=s;},inspect:async()=>receipt}});
 await f.ownerApprove();
 const oldTasks=Array.from({length:82},(_,i)=>({...task('part'+i,'base','alice',i?['part'+(i-1)]:[]),requirements:'Original requirement '+i+' '+('detailed scope '.repeat(35))}));
 const big=[{id:'base',title:'Base',kind:'phase'},...oldTasks,task('gate','base','bob',['part81'])];
 await f.call(f.lead,'propose',{expectedVersion:0,nodes:big});
 for(const n of oldTasks)await f.feedback(f.alice,n.id,n.id==='part81'?'split':'accept',1,n.id==='part81'?'Three independent checks.':'');
 await f.feedback(f.bob,'gate');
 const args={...f.at,expectedVersion:1},job=await f.service().sendLeadPlanDraft(scope,args);
 assert.match(sent.text,/split_patch/);assert.doesNotMatch(sent.text,/"previousPlan":/);assert.doesNotMatch(sent.text,/"nodeId":"part80"/);
 const steps=Array.from({length:3},(_,i)=>({title:'Check '+i,requirements:'Run check '+i,acceptance:['Check '+i+' passes']}));
 receipt={...sent,verified:true,reply:JSON.stringify({operationId:job.operationId,kind:'split_patch',items:[{nodeId:'part81',steps}]})};
 assert.equal((await f.service().reconcileLeadPlanDraft(scope,{...args,operationId:job.operationId})).outcome,'draft_created');
 const plan=(await f.board()).taskPlanReviews[0],get=id=>plan.nodes.find(n=>n.id===id);
 assert.equal(plan.nodes.length,big.length+2);assert.deepEqual(plan.feedback,[]);
 assert.deepEqual(get('gate').dependsOn,['part81']);assert.deepEqual(get('part81-s1').dependsOn,['part80']);
 assert.deepEqual(get('part81-s2').dependsOn,['part81-s1']);assert.deepEqual(get('part81').dependsOn,['part81-s2']);
 assert(get('part81').acceptance.includes('Fixture test passes'));assert.equal(get('part80').requirements,oldTasks[80].requirements.trim());
 assert.deepEqual((await f.board()).tasks,[]);
});
test('pre-send cancelled oversized revision remains eligible without replaying a submitted operation',async t=>{
 let calls=0;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:{ready:async()=>true,send:async()=>{calls++;},inspect:async()=>null}});
 await f.ownerApprove();
 const leaves=Array.from({length:82},(_,i)=>({...task('part'+i,'base','alice',i?['part'+(i-1)]:[]),requirements:'Original requirement '+i+' '+('detailed scope '.repeat(35))}));
 await f.call(f.lead,'propose',{expectedVersion:0,nodes:[{id:'base',title:'Base',kind:'phase'},...leaves,task('gate','base','bob',['part81'])]});
 for(const n of leaves)await f.feedback(f.alice,n.id,n.id==='part81'?'blocked':'accept',1,n.id==='part81'?'Unresolved dependency':'');
 await f.feedback(f.bob,'gate');
 const args={...f.at,expectedVersion:1};
 await assert.rejects(f.service().sendLeadPlanDraft(scope,args),/lead_draft_prompt_too_large/);
 const room=await f.service().readPlanRoom(scope,f.at);
 assert.equal(room.revisionPlanning.state,'cancelled');assert.equal(room.revisionPlanning.eligible,true);assert.equal(calls,0);
});
test('verified malformed compact revision permits bounded fresh correction on same unchanged snapshot',async t=>{
 let sent,receipt,count=0;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:{ready:async()=>true,send:async s=>{sent=s;count++;},inspect:async()=>receipt}});
 await f.ownerApprove();
 const leaves=Array.from({length:82},(_,i)=>({...task('part'+i,'base','alice',i?['part'+(i-1)]:[]),requirements:'Original requirement '+i+' '+('detailed scope '.repeat(35))}));
 leaves[81].acceptance=Array.from({length:9},(_,i)=>'Original condition '+i);
 await f.call(f.lead,'propose',{expectedVersion:0,nodes:[{id:'base',title:'Base',kind:'phase'},...leaves,task('gate','base','bob',['part81'])]});
 for(const n of leaves)await f.feedback(f.alice,n.id,n.id==='part81'?'split':'accept',1,n.id==='part81'?'Nine independent checks':'');
 await f.feedback(f.bob,'gate');
 const args={...f.at,expectedVersion:1},first=await f.service().sendLeadPlanDraft(scope,args);
 assert.match(sent.text,/"maxNewFinalAcceptance":3/);
 const steps=[{title:'Checks',requirements:'Run intermediate checks',acceptance:['Initial check']},{title:'Final',requirements:'Check final',acceptance:['A','B','C','D']}];
 receipt={...sent,verified:true,reply:JSON.stringify({operationId:first.operationId,kind:'split_patch',items:[{nodeId:'part81',steps}]})};
 assert.equal((await f.service().reconcileLeadPlanDraft(scope,{...args,operationId:first.operationId})).outcome,'lead_draft_format_invalid');
 assert.equal((await f.service().readPlanRoom(scope,f.at)).revisionPlanning.eligible,true);
 const second=await f.service().sendLeadPlanDraft(scope,args);assert.notEqual(second.operationId,first.operationId);assert.equal(count,2);
 steps[0].acceptance.push('D');steps[1].acceptance.pop();
 receipt={...sent,verified:true,reply:JSON.stringify({operationId:second.operationId,kind:'split_patch',items:[{nodeId:'part81',steps}]})};
 assert.equal((await f.service().reconcileLeadPlanDraft(scope,{...args,operationId:second.operationId})).outcome,'draft_created');
 const review=(await f.board()).taskPlanReviews[0];assert.equal(review.version,2);
 assert.equal(review.nodes.find(n=>n.id==='part81').acceptance.length,12);assert(review.nodes.find(n=>n.id==='part81-s1').acceptance.includes('D'));assert.deepEqual(review.feedback,[]);
});
test('a pending Lead revision must not override feedback changed after the send',async t=>{
 let sent;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:{
  ready:async()=>true,send:async s=>{sent=s;},inspect:async()=>({...sent,verified:true,
   reply:JSON.stringify({operationId:sent.operationId,kind:'plan',nodes})})
 }});
 await f.ownerApprove();await f.propose();
 await f.feedback(f.alice,'logic','split',1,'First proposal');
 await f.feedback(f.alice,'merge');await f.feedback(f.bob,'ui');
 const args={...f.at,expectedVersion:1};
 const first=await f.service().sendLeadPlanDraft(scope,args);
 await f.feedback(f.alice,'logic','split',1,'Changed proposal');
 const saved=await f.service().reconcileLeadPlanDraft(scope,{...args,operationId:first.operationId});
 assert.equal(saved.outcome,'lead_revision_feedback_changed');
 assert.equal((await f.service().readPlanRoom(scope,f.at)).version,1);
});

const lockTransport=()=>{
 const current={sent:null,receipt:null,count:0};
 return {...current,data:current,transport:{ready:async()=>true,send:async s=>{current.sent=s;current.count++;},inspect:async()=>current.receipt}};
};
function finalizeReceipt(l,decision='finalize',note=''){
 const scope=l.data.sent;
 const reviewDigest=scope.text.match(/"reviewDigest":"([^"]+)"/)?.[1];
 l.data.receipt={...scope,verified:true,reply:JSON.stringify({operationId:scope.operationId,reviewDigest,decision,note})};
}
test('public owner and verified Lead close the same employee-reviewed plan without dispatch',async t=>{
 const i=lockTransport();const f=fixture(t,{allowPlanInvitations:true,invitationTransport:i.transport});
 await f.ownerApprove();
 // Initial Lead draft through the provider, not a manual substitute.
 const draft=await f.service().sendLeadPlanDraft(scope,f.at);
 i.data.receipt={...i.data.sent,verified:true,reply:JSON.stringify({operationId:draft.operationId,kind:'plan',nodes})};
 assert.equal((await f.service().reconcileLeadPlanDraft(scope,{...f.at,operationId:draft.operationId})).outcome,'draft_created');
 const args={...f.at,version:1};
 await assert.rejects(f.service().sendLeadPlanFinalization(scope,args),/plan_feedback_required/);
 // The two employee conversations provide verified independent feedback.
 for(const [memberId,nodeIds] of [['alice',['logic','merge']],['bob',['ui']]]){
  const a={...args,memberId};
  const sent=await f.service().sendPlanInvitation(scope,a);
  i.data.receipt={...i.data.sent,verified:true,reply:JSON.stringify({invitationId:sent.invitationId,
   feedback:nodeIds.map(nodeId=>({nodeId,decision:'accept',note:''}))})};
  assert.equal((await f.service().reconcilePlanInvitation(scope,{...a,invitationId:sent.invitationId})).outcome,'imported');
 }
 const principal={kind:'local-console'};
 const execute=createTeamOperator({service:f.service(),authorize:async(p,r)=>p===principal&&r.projectKey===scope});
 const operation=(action,extra={})=>execute(principal,{...args,...extra,projectKey:scope,action});
 const ready=await f.service().readPlanRoom(scope,f.at);
 assert.equal(ready.finalization.eligible,true);
 const review=await operation('sendLeadPlanFinalization');
 assert.equal(review.state,'running');assert.equal(i.data.sent.sessionKey,'lead-session');
 assert.equal((await operation('sendLeadPlanFinalization')).operationId,review.operationId);
 assert.equal(i.data.count,4);
 const payload={operationId:review.operationId};
 finalizeReceipt(i);
 i.data.receipt={...i.data.receipt,sessionKey:'alice-session'};
 assert.equal((await operation('reconcileLeadPlanFinalization',payload)).state,'running');
 finalizeReceipt(i);
 const locked=await operation('reconcileLeadPlanFinalization',payload);
 assert.deepEqual([locked.state,locked.outcome],['settled','finalized']);
 assert.equal((await operation('reconcileLeadPlanFinalization',payload)).outcome,'finalized');
 await f.restart();
 const board=await f.board();
 assert.equal(board.taskPlanReviews[0].state,'finalized');
 assert.equal(board.taskPlanReviews[0].feedback.length,3);
 assert.deepEqual(board.tasks,[]);assert.deepEqual(board.dispatches,[]);
});
test('large finalization uses lossless compact review rows with the same digest and all acceptance evidence',async t=>{
 const i=lockTransport();const f=fixture(t,{allowPlanInvitations:true,invitationTransport:i.transport});
 await f.ownerApprove();
 const leaves=Array.from({length:90},(_,n)=>({...task('part'+n,'base','alice',n?['part'+(n-1)]:[]),acceptance:['One '+('check '.repeat(7))+n,'Two '+('result '.repeat(7))+n]}));
 const big=[{id:'base',title:'Base',kind:'phase'},...leaves,task('gate','base','bob',['part89'])];
 await f.call(f.lead,'propose',{expectedVersion:0,nodes:big});
 for(const leaf of leaves)await f.feedback(f.alice,leaf.id,'accept',1,'Verified '+leaf.id);
 await f.feedback(f.bob,'gate');
 const args={...f.at,version:1},review=await f.service().sendLeadPlanFinalization(scope,args);
 assert.equal(review.state,'running');assert.match(i.data.sent.text,/无损紧凑表/);
 const material=JSON.parse(i.data.sent.text.split('）：').at(-1));assert.equal(material.feedback.length,91);
 const last=material.feedback.find(row=>row[0]==='part89');assert.deepEqual(last[3],leaves[89].acceptance);assert.deepEqual(last[4],['part88']);assert.equal(last[5],'Verified part89');
 finalizeReceipt(i);assert.equal((await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:review.operationId})).outcome,'finalized');
 assert.equal((await f.board()).taskPlanReviews[0].state,'finalized');assert.deepEqual((await f.board()).tasks,[]);
});
test('oversized full review is losslessly segmented, exact receipts survive restart and only final decision locks',async t=>{
 const i=lockTransport(),f=fixture(t,{allowPlanInvitations:true,invitationTransport:i.transport});
 await f.ownerApprove();
 const leaves=Array.from({length:96},(_,n)=>({...task('part'+n,'base','alice',n?['part'+(n-1)]:[]),
  acceptance:['验收条件：'+'独立验证各项状态及异常恢复。'.repeat(6)+n,'另行检查边界与依赖'+n]}));
 const gate=task('gate','base','bob',['part95']);await f.call(f.lead,'propose',{expectedVersion:0,nodes:[{id:'base',title:'Base',kind:'phase'},...leaves,gate]});
 const note=n=>'本任务已接受，必须保留全部原始验收证据，'+('核实实际输入与输出及状态；'.repeat(6))+n;
 for(const [n,leaf] of leaves.entries())await f.feedback(f.alice,leaf.id,'accept',1,note(n));
 await f.feedback(f.bob,'gate','accept',1,note(96));
 const args={...f.at,version:1},received=[],phases=[];let digest,total;
 for(let n=1;n<=120;n++){
  const run=await f.service().sendLeadPlanFinalization(scope,args);
  assert.equal(run.state,'running');
  if(!run.partIndex){
   assert.equal(received.length,97);assert.match(i.data.sent.text,/段摘要/);
   assert.equal((await f.board()).taskPlanReviews[0].state,'discussion');
   finalizeReceipt(i);
   assert.equal((await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:run.operationId})).outcome,'finalized');
   assert.equal((await f.board()).taskPlanReviews[0].state,'finalized');break;
  }
  assert.equal(run.partIndex,n);total=run.partCount;assert.ok(total>=2);
  const text=i.data.sent.text;assert.ok(text.length<=22000);assert.ok(Buffer.byteLength(text)<=40000);
  const [instruction,packet]=text.split('\n材料：'),header=JSON.parse(instruction.slice(instruction.indexOf('{"operationId"')));
  if(!digest)digest=header.reviewDigest;assert.equal(header.reviewDigest,digest);
  const data=JSON.parse(packet);received.push(...data.feedback);phases.push(...data.phases);
  assert.equal((await f.service().sendLeadPlanFinalization(scope,args)).operationId,run.operationId);
  i.data.receipt={...i.data.sent,sessionKey:'wrong-session',verified:true,reply:JSON.stringify(header)};
  assert.equal((await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:run.operationId})).state,'running');
  i.data.receipt={...i.data.sent,verified:true,reply:JSON.stringify(header)};
  const r=await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:run.operationId});
  assert.equal(r.outcome,'part_accepted');assert.equal((await f.board()).taskPlanReviews[0].state,'discussion');
  assert.equal((await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:run.operationId})).outcome,'part_accepted');
  if(n===1)await f.restart();
 }
 assert.deepEqual(phases,['Base']);assert.equal(received.length,97);assert.deepEqual(received.map(x=>x.nodeId),[...leaves.map(x=>x.id),'gate']);
 for(const [n,entry] of received.entries()){
  assert.deepEqual(entry.acceptance,[...leaves,gate][n].acceptance);
  assert.deepEqual(entry.dependencies,[...leaves,gate][n].dependsOn);assert.equal(entry.feedback,note(n));
 }
 assert.equal(i.data.count,total+1);assert.deepEqual((await f.board()).tasks,[]);
});

test('observed large packet revision stops finalization without treating an observed ACK as proof',async t=>{
 const i=lockTransport();let observed=null;i.transport.reviewObserved=async()=>observed;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:i.transport});await f.ownerApprove();
 const leaves=Array.from({length:60},(_,n)=>({...task('node'+n,'base','alice'),acceptance:['独立验证模块与接口。'.repeat(15)+n]}));
 await f.call(f.lead,'propose',{expectedVersion:0,nodes:[{id:'base',title:'Base',kind:'phase'},...leaves]});
 for(const leaf of leaves)await f.feedback(f.alice,leaf.id,'accept',1,'核实原始验收与失败路径。'.repeat(10)+leaf.id);
 const args={...f.at,version:1},run=await f.service().sendLeadPlanFinalization(scope,args);
 assert.equal(run.partIndex,1);const header=JSON.parse(i.data.sent.text.split('\n材料：')[0].split('只返回 JSON：')[1]);
 const req={...args,operationId:run.operationId,confirm:true};
 observed={...i.data.sent,source:'observed_owner_review',reply:JSON.stringify(header)};
 await assert.rejects(f.service().reviewObservedLeadRevision(scope,{...req,confirm:false}),/denied/);
 await assert.rejects(f.service().reviewObservedLeadRevision(scope,req),/plan_observed_revision_only/);
 assert.equal((await f.board()).taskPlanReviews[0].state,'discussion');
 observed.reply=JSON.stringify({...header,decision:'revise',partDigest:'wrong',note:'node0 clarify test'});
 await assert.rejects(f.service().reviewObservedLeadRevision(scope,req),/plan_lock_reply_invalid/);
 observed.reply=JSON.stringify({...header,decision:'revise',note:'node0 clarify isolated acceptance'});
 const result=await f.service().reviewObservedLeadRevision(scope,req);
 assert.equal(result.outcome,'revise');assert.equal(result.source,'observed_owner_review');assert.equal(result.note,'node0 clarify isolated acceptance');
 assert.equal((await f.service().reviewObservedLeadRevision(scope,req)).outcome,'revise');
 assert.equal((await f.board()).taskPlanReviews[0].state,'discussion');assert.equal((await f.board()).taskPlanReviews[0].feedback.length,60);assert.deepEqual((await f.board()).tasks,[]);
 assert.equal(i.data.count,1);
 const room=await f.service().readPlanRoom(scope,f.at);assert.equal(room.revisionPlanning.eligible,true);
 const draft=await f.service().sendLeadPlanDraft(scope,{...f.at,expectedVersion:1});assert.equal(draft.state,'running');assert.match(i.data.sent.text,/revision_patch/);
 const change={nodeId:'node0',requirements:leaves[0].requirements+' Clarify isolated test.',acceptance:[...leaves[0].acceptance,'独立最小验收'],dependsOn:[]};
 i.data.receipt={...i.data.sent,verified:true,reply:JSON.stringify({operationId:draft.operationId,kind:'revision_patch',items:[change],note:'说明：仅独立验收，不授权任何发布'})};
 const result2=await f.service().reconcileLeadPlanDraft(scope,{...f.at,expectedVersion:1,operationId:draft.operationId});assert.equal(result2.outcome,'draft_created');assert.equal(result2.advisoryNote,'说明：仅独立验收，不授权任何发布');
 const nextPlan=(await f.board()).taskPlanReviews[0];assert.equal(nextPlan.version,2);assert.equal(nextPlan.nodes.find(x=>x.id==='node0').requirements,change.requirements);assert.equal(nextPlan.nodes.find(x=>x.id==='node1').requirements,leaves[1].requirements);assert.equal(nextPlan.feedback.length,0);

});

test('changed employee feedback invalidates the older Lead reply, and a new Lead can request revision',async t=>{
 const i=lockTransport();const f=fixture(t,{allowPlanInvitations:true,invitationTransport:i.transport});
 await f.ownerApprove();await f.propose();
 await f.feedback(f.alice,'logic');await f.feedback(f.alice,'merge');await f.feedback(f.bob,'ui');
 const args={...f.at,version:1};
 const old=await f.service().sendLeadPlanFinalization(scope,args);
 await f.feedback(f.bob,'ui','blocked',1,'缺验收用例');
 finalizeReceipt(i);
 const rejected=await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:old.operationId});
 assert.equal(rejected.outcome,'plan_feedback_required');
 await f.feedback(f.bob,'ui','accept',1,'新的验收用例已确认');
 const next=await f.service().sendLeadPlanFinalization(scope,args);
 assert.notEqual(next.operationId,old.operationId);
 finalizeReceipt(i,'revise','需要进一步拆分整合阶段');
 const returned=await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:next.operationId});
 assert.equal(returned.outcome,'revise');assert.match(returned.note,/拆分/);
 const room=await f.service().readPlanRoom(scope,f.at);
 assert.equal(room.state,'discussion');assert.equal(room.finalization.outcome,'revise');
 assert.deepEqual((await f.board()).tasks,[]);
});
test('late confirmation from an older plan version cannot lock the newer version',async t=>{
 const i=lockTransport();const f=fixture(t,{allowPlanInvitations:true,invitationTransport:i.transport});
 await f.ownerApprove();await f.propose();
 await f.feedback(f.alice,'logic');await f.feedback(f.alice,'merge');await f.feedback(f.bob,'ui');
 const args={...f.at,version:1};
 const first=await f.service().sendLeadPlanFinalization(scope,args);
 await f.propose(1);finalizeReceipt(i);
 const room=await f.service().readPlanRoom(scope,f.at);
 assert.equal(room.version,2);assert.equal(room.finalization.version,1);
 const value=await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:first.operationId});
 assert.equal(value.outcome,'plan_version_conflict');
 assert.equal((await f.service().readPlanRoom(scope,f.at)).state,'discussion');
});

test('group console exposes reviewed finalization behind the real HTTP operator boundary',async t=>{
 const i=lockTransport();const f=fixture(t,{allowPlanInvitations:true,invitationTransport:i.transport});
 await f.ownerApprove();await f.propose();
 await f.feedback(f.alice,'logic');await f.feedback(f.alice,'merge');await f.feedback(f.bob,'ui');
 const owner={kind:'local-console'};
 const execute=createTeamOperator({service:f.service(),authorize:async(p,r)=>p===owner&&r.projectKey===scope});
 const {server,token}=createConsoleServer({diagnostics:{record(){}}},{team:true,teamOperator:r=>execute(owner,r)});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port;
 const submit=(action,args,authToken=token)=>fetch(origin+'/api/team/operator',{method:'POST',headers:{
  origin,'content-type':'application/json','x-console-token':authToken
 },body:JSON.stringify({action,projectKey:scope,...args})});
 const ui=await fetch(origin+'/team-lead-finalization-ui.js');
 assert.equal(ui.status,200);assert.match(await ui.text(),/请 Lead 核对定稿/);
 const req={...f.at,version:1};
 assert.equal((await submit('sendLeadPlanFinalization',req,'wrong')).status,403);
 assert.notEqual((await submit('sendLeadPlanFinalization',{...req,reviewDigest:'owner-forged'})).status,200);
 assert.equal(i.data.count,0);
 const reply=await submit('sendLeadPlanFinalization',req);
 assert.equal(reply.status,200);
 const job=await reply.json();finalizeReceipt(i);
 const done=await submit('reconcileLeadPlanFinalization',{...req,operationId:job.operationId});
 assert.equal(done.status,200);assert.equal((await done.json()).outcome,'finalized');
});

async function finalizeFixture(f,orderedNodes=nodes){
 await f.ownerApprove();
 await f.call(f.lead,'propose',{expectedVersion:0,nodes:orderedNodes});
 await f.feedback(f.alice,'logic');await f.feedback(f.alice,'merge');await f.feedback(f.bob,'ui');
 await f.call(f.lead,'finalize',{version:1});
 return {...f.at,version:1};
}
test('owner staging is atomic and idempotent, preserves forward dependencies and pins members',async t=>{
 const f=fixture(t,{allowHierarchicalPlanExecution:true});
 await f.ownerApprove();
 const input={...f.at,version:1};
 await assert.rejects(f.service().stageFinalizedTaskPlan(scope,input),/plan_room_not_found/);
 await f.call(f.lead,'propose',{expectedVersion:0,nodes:[...nodes].reverse()});
 await assert.rejects(f.service().stageFinalizedTaskPlan(scope,input),/finalized_plan_required/);
 await f.feedback(f.alice,'logic');await f.feedback(f.alice,'merge');await f.feedback(f.bob,'ui');
 await f.call(f.lead,'finalize',{version:1});
 const principal={kind:'local-console'};
 const operate=createTeamOperator({service:f.service(),authorize:async(p,{projectKey})=>p===principal&&projectKey===scope});
 const stage=()=>operate(principal,{...input,action:'stageFinalizedTaskPlan',projectKey:scope});
 await assert.rejects(operate({}, {...input,action:'stageFinalizedTaskPlan',projectKey:scope}),/operator_access_denied/);
 await assert.rejects(f.service().stageFinalizedTaskPlan(scope,{...input,version:2}),/finalized_plan_required/);
 let result=await stage();
 assert.deepEqual(result,{taskCount:3,state:'staged',replayed:false});
 assert.equal((await stage()).replayed,true);
 const board=await f.board();
 const tasks=board.tasks;
 const byNode=id=>tasks.find(t=>t.hierarchicalPlan.nodeId===id);
 assert.deepEqual(byNode('merge').dependencies,[byNode('logic').id,byNode('ui').id]);
 assert.deepEqual(byNode('logic').hierarchicalPlan.path.map(p=>p.id),['implementation','modules']);
 assert.equal(byNode('ui').hierarchicalPlan.memberId,'bob');
 assert.ok(tasks.every(t=>t.executionHold===true));
 assert.equal(board.productProgress.find(p=>p.requestId===f.at.id).state,'execution_on_hold');
 assert.equal(board.planExecution.find(p=>p.requestId===f.at.id).state,'awaiting_release');
 assert.equal(board.planExecution[0].totals.total,3);
 const pool=()=>[...f.members.list(scope)];
 const health=()=>pool().map(m=>({projectKey:scope,memberId:m.id,generation:m.generation,state:'idle'}));
 const scheduler=()=>planTeamDispatch({projectKey:scope,tasks:lastBoard.tasks,members:pool(),health:health(),allowHierarchicalExecution:true});
 let lastBoard=board;
 assert.equal(scheduler().assignments.length,0);
 await assert.rejects(f.service().releaseFinalizedTaskPlan(scope,input),/hierarchical_execution_confirmation_required/);
 result=await f.service().releaseFinalizedTaskPlan(scope,{...input,confirm:true});
 assert.deepEqual(result,{taskCount:3,state:'released',replayed:false});
 await f.restart();
 lastBoard=await f.board();
 assert.equal(lastBoard.dispatches.length,0);
 assert.equal(lastBoard.scheduler.automatic,false);
 assert.equal(lastBoard.productProgress.find(p=>p.requestId===f.at.id).state,'awaiting_dispatch');
 assert.deepEqual(new Map(scheduler().assignments.map(x=>[x.taskId,x.memberId])),new Map([[byNode('logic').id,'alice'],[byNode('ui').id,'bob']]));
 assert.equal(planTeamDispatch({projectKey:scope,tasks:lastBoard.tasks,members:pool(),health:health()}).assignments.length,0);
 const store=openTeamTaskPlan(join(f.dataRoot,'tasks.sqlite'));
 try{
  const logic=store.get(scope,byNode('logic').id);
  assert.throws(()=>store.transition(scope,logic.id,{expectedRevision:logic.revision,state:'assigned',memberId:'eve',
   assignmentGeneration:1}),/task_not_dispatchable/);
  const merge=store.get(scope,byNode('merge').id);
  assert.throws(()=>store.transition(scope,merge.id,{expectedRevision:merge.revision,state:'assigned',memberId:'alice',
   assignmentGeneration:1}),/task_not_dispatchable/);
 }finally{store.close();}
 f.members.bind(scope,'bob',{sessionKey:'bob-new',expectedGeneration:1});
 assert.deepEqual(scheduler().assignments.map(x=>x.memberId),['alice']);
});
test('unchanged bindings are required to stage or release, and policy defaults to blocked',async t=>{
 const f=fixture(t);
 const args=await finalizeFixture(f);
 await f.service().stageFinalizedTaskPlan(scope,args);
 await assert.rejects(f.service().releaseFinalizedTaskPlan(scope,{...args,confirm:true}),/hierarchical_execution_disabled/);
 const g=fixture(t,{allowHierarchicalPlanExecution:true});
 const exact=await finalizeFixture(g);
 g.members.bind(scope,'bob',{sessionKey:'bob-replaced',expectedGeneration:1});
 await assert.rejects(g.service().stageFinalizedTaskPlan(scope,exact),/plan_assignee_changed/);
 assert.equal((await g.board()).tasks.length,0);
 const h=fixture(t,{allowHierarchicalPlanExecution:true});
 const staged=await finalizeFixture(h);
 await h.service().stageFinalizedTaskPlan(scope,staged);
 h.members.bind(scope,'alice',{sessionKey:'alice-replaced',expectedGeneration:1});
 await assert.rejects(h.service().releaseFinalizedTaskPlan(scope,{...staged,confirm:true}),/plan_assignee_changed/);
 assert.ok((await h.board()).tasks.every(x=>x.executionHold===true));
});

test('restricted release honors exact request and phase, leaves later work held, and never dispatches',async t=>{
 const policy={phaseIds:['implementation']};
 const f=fixture(t,{allowHierarchicalPlanExecution:true,hierarchicalPhaseScope:policy});
 const args=await finalizeFixture(f);
 Object.assign(policy,{requestId:args.id,requestRevision:args.requestRevision,version:args.version});
 await f.service().stageFinalizedTaskPlan(scope,args);
 const op=createTeamOperator({service:f.service(),authorize:async principal=>principal.kind==='local-console'});
 const release=(fields,principal={kind:'local-console'})=>op(principal,{...args,action:'releaseFinalizedTaskPlan',projectKey:scope,...fields});
 await assert.rejects(release({phaseId:'implementation',confirm:true},{}),/operator_access_denied/);
 await assert.rejects(release({confirm:true}),/hierarchical_phase_not_authorized/);
 await assert.rejects(release({phaseId:'integration',confirm:true}),/hierarchical_phase_not_authorized/);
 await assert.rejects(release({phaseId:'implementation'}),/hierarchical_execution_confirmation_required/);
 await assert.rejects(release({version:2,phaseId:'implementation',confirm:true}),/hierarchical_phase_not_authorized/);
 assert.deepEqual(await release({phaseId:'implementation',confirm:true}),{taskCount:2,state:'released',replayed:false,phaseId:'implementation'});
 assert.equal((await release({phaseId:'implementation',confirm:true})).replayed,true);
 policy.phaseIds.push('integration','logic');
 await assert.rejects(release({phaseId:'logic',confirm:true}),/invalid_release_phase/);
 await assert.rejects(release({phaseId:'integration',confirm:true}),/phase_dependencies_unverified/);
 const board=await f.board();
 assert.equal(board.dispatches.length,0);
 assert.deepEqual(Object.fromEntries(board.tasks.map(x=>[x.hierarchicalPlan.nodeId,x.executionHold])),{logic:false,ui:false,merge:true});
});

test('only authenticated Lead can request a branch for an explicitly released phase',async t=>{
 const gate={phaseIds:['implementation']};
 let invoked=0;
 const f=fixture(t,{allowHierarchicalPlanExecution:true,hierarchicalPhaseScope:gate,
  async preparePhaseBranch(p,args,{authorize}){
   assert.equal(p,scope);assert.equal(await authorize(),true);invoked++;
   return {branch:'oc/phase/fixture'};
  }});
 const args=await finalizeFixture(f);Object.assign(gate,{requestId:args.id,requestRevision:args.requestRevision,version:args.version});
 await f.service().stageFinalizedTaskPlan(scope,args);
 const call=(m,phaseId='implementation')=>f.service().createBoundDevelopmentTools({
  identity:{projectKey:scope,memberId:m.id,sessionKey:m.session_key,generation:m.generation},
  verifyBinding:async()=>true,authorizePath:async()=>false
 }).call('openclaw_team_prepare_phase_branch',{...args,phaseId},{route:{shared:false},binding:{projectKey:scope}});
 await assert.rejects(call(f.lead),/phase_branch_denied/);
 await f.service().releaseFinalizedTaskPlan(scope,{...args,phaseId:'implementation',confirm:true});
 await assert.rejects(call(f.alice),/leader_access_denied/);
 await assert.rejects(call(f.lead,'integration'),/phase_branch_denied/);
 assert.deepEqual(await call(f.lead),{branch:'oc/phase/fixture'});
 assert.equal(invoked,1);
 assert.equal((await f.board()).dispatches.length,0);
});

test('a confirmed operator delivery advances in background without turning on regular dispatch',async t=>{
 const baseCommit='a'.repeat(40),candidate='b'.repeat(40),targetId='fixture',phaseId='implementation',calls=[];
 const deliveryScope={baseCommit,targetId,phaseId};
 let ready;
 const arrived=new Promise(resolve=>{ready=resolve;});
 const f=fixture(t,{deliveryScope,intervalMs:1000,deliveryPipeline:{
  background:true,
  start:r=>calls.push(r.step),
  inspect:r=>{
   const proof={projectKey:r.projectKey,targetId,operationId:r.operationId,step:r.step,verified:true,outcome:'passed'};
   if(r.step==='implement')return {...proof,baseCommit,commit:candidate};
   if(r.step==='verify')return {...proof,commit:candidate,testsPassed:31,testsFailed:0,browserVerified:true};
   ready();return {...proof,commit:candidate,httpVerified:true,url:'http://127.0.0.1:18546/',expiresAt:Date.now()+60_000};
  }
 }});
 const args=await finalizeFixture(f);Object.assign(deliveryScope,args);
 const op=createTeamOperator({service:f.service(),authorize:async p=>p.kind==='local-console'});
 const request={...args,projectKey:scope,action:'beginAutonomousDelivery',baseCommit,targetId,phaseId,confirm:true};
 await assert.rejects(op({},request),/operator_access_denied/);
 await assert.rejects(op({kind:'local-console'},{...request,phaseId:'integration'}),/delivery_approval_required/);
 assert.equal((await op({kind:'local-console'},request)).state,'planned');
 const keepAlive=setTimeout(()=>{},2000);
 try{await arrived;await new Promise(resolve=>setImmediate(resolve));}finally{clearTimeout(keepAlive);}
 const res=await op({kind:'local-console'},{action:'readAutonomousDelivery',projectKey:scope,id:args.id});
 assert.equal(res.state,'ready');assert.equal(res.candidate,candidate);
 assert.deepEqual(calls,['implement','verify','preview']);
 const board=await f.board();assert.equal(board.scheduler.automatic,false);assert.equal(board.dispatches.length,0);
});

test('bounded revision advisory still rejects non-text notes and unauthorized extra fields',async t=>{
 for(const extra of [{note:{approve:true}},{note:'x'.repeat(4001)},{note:'plain',approved:true}]){
  const i=lockTransport(),f=fixture(t,{allowPlanInvitations:true,invitationTransport:i.transport});await f.ownerApprove();await f.propose();
  await f.feedback(f.alice,'logic');await f.feedback(f.alice,'merge');await f.feedback(f.bob,'ui');
  const args={...f.at,version:1};const run=await f.service().sendLeadPlanFinalization(scope,args);
  finalizeReceipt(i,'revise','logic clarify isolated acceptance');
  const resolution=await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:run.operationId});assert.equal(resolution.outcome,'revise');
  const draft=await f.service().sendLeadPlanDraft(scope,{...f.at,expectedVersion:1});assert.equal(draft.state,'running');assert.match(i.data.sent.text,/revision_patch/);
  const original=nodes.find(n=>n.id==='logic');const change={nodeId:'logic',requirements:original.requirements+' Clarify.',acceptance:original.acceptance,dependsOn:original.dependsOn};
  i.data.receipt={...i.data.sent,verified:true,reply:JSON.stringify({operationId:draft.operationId,kind:'revision_patch',items:[change],...extra})};
  const result=await f.service().reconcileLeadPlanDraft(scope,{...f.at,expectedVersion:1,operationId:draft.operationId});
  assert.equal(result.outcome,'lead_draft_format_invalid');assert.equal((await f.board()).taskPlanReviews[0].version,1);assert.deepEqual((await f.board()).tasks,[]);
 }
});

test('operator-reviewed observed revision creates only a new pending draft with exact prior scope',async t=>{
 const i=lockTransport();let observed=null;i.transport.reviewObservedRevisionDraft=async()=>observed;
 const f=fixture(t,{allowPlanInvitations:true,invitationTransport:i.transport});await f.ownerApprove();await f.propose();
 await f.feedback(f.alice,'logic');await f.feedback(f.alice,'merge');await f.feedback(f.bob,'ui');
 const args={...f.at,version:1};const run=await f.service().sendLeadPlanFinalization(scope,args);
 finalizeReceipt(i,'revise','logic clarify isolated acceptance');
 assert.equal((await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:run.operationId})).outcome,'revise');
 const draft=await f.service().sendLeadPlanDraft(scope,{...f.at,expectedVersion:1});const request={...f.at,expectedVersion:1,operationId:draft.operationId,confirm:true};
 const original=nodes.find(n=>n.id==='logic'),change={nodeId:'logic',requirements:original.requirements+' Clarify isolated test.',acceptance:original.acceptance,dependsOn:original.dependsOn};
 observed={...i.data.sent,source:'observed_owner_revision_draft',reply:JSON.stringify({operationId:draft.operationId,kind:'revision_patch',items:[change],note:'advisory only'})};
 i.data.receipt=null;
 assert.equal((await f.service().reconcileLeadPlanDraft(scope,request)).state,'running');
 await assert.rejects(f.service().reviewObservedLeadRevisionDraft(scope,{...request,confirm:false}),/denied/);
 const good=observed;observed={...good,sessionKey:'wrong'};
 await assert.rejects(f.service().reviewObservedLeadRevisionDraft(scope,request),/unverified/);
 observed={...good,reply:JSON.stringify({operationId:draft.operationId,kind:'revision_patch',items:[{...change,nodeId:'ui'}]})};
 await assert.rejects(f.service().reviewObservedLeadRevisionDraft(scope,request),/format_invalid/);
 assert.equal((await f.board()).taskPlanReviews[0].version,1);
 observed=good;const recovered=await f.service().reviewObservedLeadRevisionDraft(scope,request);
 assert.equal(recovered.outcome,'draft_created');assert.equal(recovered.source,'observed_owner_revision_draft');assert.equal(recovered.advisoryNote,'advisory only');
 const board=await f.board(),plan=board.taskPlanReviews[0];assert.equal(plan.version,2);assert.equal(plan.state,'discussion');assert.equal(plan.feedback.length,0);assert.deepEqual(board.tasks,[]);
});

test('exact Lead finalization not-submitted recovers same digest without reusing request and stops after three attempts',async t=>{
 const i=lockTransport(),f=fixture(t,{allowPlanInvitations:true,invitationTransport:i.transport});await f.ownerApprove();await f.propose();
 await f.feedback(f.alice,'logic');await f.feedback(f.alice,'merge');await f.feedback(f.bob,'ui');
 const args={...f.at,version:1},seen=new Set();let prevDigest=null;
 for(let attempt=1;attempt<=3;attempt++){
  const run=await f.service().sendLeadPlanFinalization(scope,args);assert.equal(run.state,'running');assert.ok(!seen.has(run.operationId));seen.add(run.operationId);
  const digest=/"reviewDigest":"([A-Za-z0-9_-]{43})"/.exec(i.data.sent.text)[1];if(prevDigest)assert.equal(digest,prevDigest);prevDigest=digest;
  i.data.receipt={...i.data.sent,verified:true,notSubmitted:true,sessionKey:'wrong'};
  assert.equal((await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:run.operationId})).state,'running');
  assert.equal((await f.service().sendLeadPlanFinalization(scope,args)).operationId,run.operationId);
  i.data.receipt={...i.data.sent,verified:true,notSubmitted:true};
  const no=await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:run.operationId});
  assert.equal(no.state,attempt===3?'retry_limit':'not_submitted');
  assert.equal((await f.board()).taskPlanReviews[0].state,'discussion');assert.deepEqual((await f.board()).tasks,[]);
  if(attempt===2)await f.restart();
 }
 assert.equal((await f.service().sendLeadPlanFinalization(scope,args)).state,'retry_limit');assert.equal(i.data.count,3);
});

test('segmented Lead no-submit recovers precisely the same part, then advances only on fresh actual ACK',async t=>{
 const i=lockTransport(),f=fixture(t,{allowPlanInvitations:true,invitationTransport:i.transport});await f.ownerApprove();
 const leaves=Array.from({length:60},(_,n)=>({...task('node'+n,'base','alice'),acceptance:['独立验证模块与接口。'.repeat(15)+n]}));
 await f.call(f.lead,'propose',{expectedVersion:0,nodes:[{id:'base',title:'Base',kind:'phase'},...leaves]});
 for(const leaf of leaves)await f.feedback(f.alice,leaf.id,'accept',1,'核实原始验收与失败路径。'.repeat(10)+leaf.id);
 const args={...f.at,version:1},r1=await f.service().sendLeadPlanFinalization(scope,args),h1=JSON.parse(i.data.sent.text.split('\n材料：')[0].split('只返回 JSON：')[1]);assert.equal(r1.partIndex,1);
 i.data.receipt={...i.data.sent,verified:true,notSubmitted:true};
 assert.equal((await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:r1.operationId})).state,'not_submitted');
 const r2=await f.service().sendLeadPlanFinalization(scope,args),h2=JSON.parse(i.data.sent.text.split('\n材料：')[0].split('只返回 JSON：')[1]);
 assert.notEqual(r2.operationId,r1.operationId);assert.equal(r2.partIndex,1);assert.equal(h2.partDigest,h1.partDigest);assert.equal(h2.reviewDigest,h1.reviewDigest);
 i.data.receipt={...i.data.sent,verified:true,reply:JSON.stringify(h2)};
 assert.equal((await f.service().reconcileLeadPlanFinalization(scope,{...args,operationId:r2.operationId})).outcome,'part_accepted');
 assert.equal((await f.service().sendLeadPlanFinalization(scope,args)).partIndex,2);assert.deepEqual((await f.board()).tasks,[]);
});
