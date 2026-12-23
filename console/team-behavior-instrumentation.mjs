export function createEmployeeBehaviorObserver(recordBehavior){
  const actionMap={
   openclaw_team_directory:'team.lookup',openclaw_team_my_relationships:'relationships.lookup',
   openclaw_team_message_send:'message.send',openclaw_team_message_inbox:'message.inbox',
   openclaw_team_message_ack:'message.ack',openclaw_team_staffing_request:'staffing.request',
   openclaw_team_prepare_phase_branch:'task.branch.prepare',openclaw_team_task_checkpoint:'task.checkpoint',openclaw_team_task_round_status:'task.round.read',openclaw_team_continue_task:'task.round.queue',openclaw_team_plan_read:'plan.read',openclaw_team_plan_propose:'plan.propose',
   openclaw_team_plan_room_read:'plan.room.read',openclaw_team_plan_room_post:'plan.room.post',
   openclaw_team_plan_feedback:'plan.feedback',openclaw_team_plan_finalize:'plan.finalize',
   openclaw_team_product_requests:'leader.request.read',openclaw_team_propose_plan:'leader.proposal',
   openclaw_team_product_delivery_status:'leader.review',openclaw_team_submit_product_report:'leader.report'
  };
  return async(identity,tool,args,call)=>{
   const action=actionMap[tool]??'tool.invoke',started=Date.now();
   const targetId=tool==='openclaw_team_message_send'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(args?.recipient??'')?args.recipient:null;
   const actionName=tool==='openclaw_team_message_send'&&args?.replyTo?'message.reply':action;
   try{const result=await call();recordBehavior(identity.projectKey,{actorKind:'employee',actorId:identity.memberId,action:actionName,outcome:tool==='openclaw_team_shell_submit'?'pending':'completed',targetId,source:'mcp',toolName:tool,durationMs:Date.now()-started,
    itemCount:action==='team.lookup'&&Array.isArray(result)?result.length:null});return result;}
   catch(e){recordBehavior(identity.projectKey,{actorKind:'employee',actorId:identity.memberId,action:actionName,outcome:'blocked',targetId,source:'mcp',toolName:tool,durationMs:Date.now()-started});throw e;}
  };
}

export function withOperatorBehavior(service,executeAction){
 const observed={stageFinalizedTaskPlan:'plan.tasks.stage',releaseFinalizedTaskPlan:'plan.tasks.release',postPlanRoom:'plan.room.post',submitProductRequest:'leader.request.submit',decideProductRequest:'leader.review',decideStaffing:'staffing.decision',
  startLeadSuccession:'session.replace',createEmployeeChat:'session.create',advanceEmployeeChatEnrollment:'onboarding.start',initializeEmployeeChat:'onboarding.start',
  reconcileEmployeeInitialization:'onboarding.reconcile',bindMember:'session.bind',prepareEmployeeChatReplacement:'session.replace',
  retireMember:'employee.retire'};
 return async function execute(principal,request){
  const output=await executeAction(principal,request);
  const key=request?.action,action=Object.hasOwn(observed,key)?observed[key]:null;
  if(action&&typeof service.recordOperatorBehavior==='function'){
   const target=request.memberId??request.id??request.requestId??null;
   const phase=output?.phase??output?.state;
   const outcome=key==='startLeadSuccession'?'pending':phase==='uncertain'||phase==='reconciliation_required'?'uncertain':
    ['creation_pending','reserved','submitting','acknowledged'].includes(phase)?'pending':'completed';
   service.recordOperatorBehavior(request.projectKey,{actorKind:'operator',actorId:'operator',action,outcome,source:'console',
    targetId:typeof target==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(target)?target:null});
  }
  return output;
 };
}
