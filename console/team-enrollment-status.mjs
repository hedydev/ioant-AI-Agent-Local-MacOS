// Pure projection: status is evidence, never permission to retry or send.
const spec={
 ready:['已入职','会话与岗位回执均已核验。','无需处理','none','verified'],
 retired:['已离职','不再参与员工调度。','无需处理','none','verified'],
 replacement:['等待会话更换','员工正在更换会话，不能沿用旧绑定。','核查换绑记录，完成新会话验证后再入职。','lead','member'],
 registration_required:['等待项目登记','已登记员工；尚未核对项目的会话归属。','先核对项目映射，再选择已授权的会话。','lead','member'],
 waiting_for_chat:['等待会话','员工已登记；没有本代会话创建回执，也没有待验证的候选会话。','核查是否已有同项目会话；如没有，再由授权操作员创建一次。','lead','member'],
 creation_reserved:['创建尚未提交','有创建操作记录，但未发现提交回执。','核对原操作的授权和状态，继续原操作；不要新增操作。','lead','reserved'],
 creation_pending:['等待创建回执','原创建请求正在核查，尚不能确认创建结果。','用原操作 ID 查询，不发起第二次创建。','system','reserved'],
 creation_unknown:['创建结果待核查','原创建请求结果未知；不能判成没有创建。','核查原操作 ID 的回执；不要重建，也不要改用名称猜测。','lead','reserved'],
 provider_ack:['等待会话登记','有创建回执；候选会话尚未完成登记。','用回执会话 ID 核对项目，登记原会话，不重复创建。','lead','provider_receipt'],
 verification_required:['等待项目归属核验','已有候选会话，但尚无当前代的有效验证。','核对账号与项目归属后，才可绑定。','lead','candidate'],
 binding_pending:['等待完成绑定','候选会话已通过归属核验，当前尚未绑定。','完成身份验证和绑定；仍不能派发工作。','lead','scope_verified'],
 binding_uncertain:['绑定待核查','存在绑定记录，但没有当前代的可验证会话证据。','核对会话注册、员工代次和项目归属；不通过标题修复。','lead','member'],
 onboarding_pending:['等待入职回执','会话已绑定，岗位规则的入职回执尚未通过。','核对当前岗位版本，确认后才允许接任务。','lead','bound'],
 onboarding_running:['正在初始化','会话已登记，正在等待本次入职的原始确认回执。','系统核对原请求，不会再发送。','system','bound'],
 onboarding_unknown:['入职结果待核查','原入职请求仍在执行或结果未知。','查询原请求回执，不重复发送，不派单。','lead','bound']
};
const operationId=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x)?x:null;
function projectState(state,owner,op=null){
 const [label,reason,nextAction,nextActor,lastVerified]=spec[state];
 return {state,label,reason,nextAction,nextActor:owner==='ceo-assistant'?(nextActor==='lead'?'assistant':nextActor==='system'?'assistant_system':nextActor):nextActor,lastVerified,leadOwnerId:owner??null,operationId:operationId(op),open:!['ready','retired'].includes(state)};
}
export function projectEnrollmentStatus({member,binding,creation,candidate,onboarding,lane,projectRegistered,leadOwnerId,now=Date.now()}){
 const m=member;
 const result=(state,id)=>projectState(state,leadOwnerId,id);
 if(m.state==='retired')return result('retired');
 if(binding?.state==='bound'){
  if(onboarding?.generation===m.generation&&onboarding.ready===true)return result('ready');
  if(lane?.generation===m.generation&&lane.work_key?.startsWith('onboard:')){
   if(['reserved','running'].includes(lane.state))return result('onboarding_running',lane.id);
   if(lane.state==='uncertain')return result('onboarding_unknown',lane.id);
  }
  return result('onboarding_pending');
 }
 if(binding?.state==='unknown')return result('binding_uncertain');
 const currentOp=creation?.generation===m.generation+1?creation:null;
 if(currentOp?.state==='uncertain')return result('creation_unknown',currentOp.requestId);
 if(currentOp?.state==='submitting')return result('creation_pending',currentOp.requestId);
 if(candidate?.generation===m.generation+1){
  const fresh=Number.isSafeInteger(candidate.verifiedAt)&&candidate.verifiedAt<=now&&now-candidate.verifiedAt<=300000;
  return result(fresh?'binding_pending':'verification_required',currentOp?.requestId);
 }
 if(currentOp?.state==='reserved')return result('creation_reserved',currentOp.requestId);
 if(currentOp&&['acknowledged','complete'].includes(currentOp.state))return result('provider_ack',currentOp.requestId);
 return result(m.state==='replacement_pending'?'replacement':projectRegistered?'waiting_for_chat':'registration_required');
}

export function projectMemberEnrollment({member,providerId,chats=[],creations=[],onboarding=[],lanes=[],leadOwnerId}){
 const {session_key,...m}=member;
 const bound=session_key&&chats.find(c=>c.chatId===session_key&&c.memberId===m.id&&c.generation===m.generation&&Number.isSafeInteger(c.verifiedAt));
 const pending=!session_key&&chats.find(c=>c.memberId===m.id&&c.generation===m.generation+1);
 const canLink=!!bound&&/^g-p-[0-9a-f]{32}$/.test(providerId??'')&&!!operationId(bound.chatId);
 const chatBinding=canLink?{state:'bound',title:bound.desiredTitle,url:'https://chatgpt.com/g/'+providerId+'/c/'+bound.chatId}:
  pending?{state:'pending',title:pending.desiredTitle}:{state:session_key?'unknown':'unbound'};
 const enrollmentStatus=projectEnrollmentStatus({member:m,binding:chatBinding,candidate:pending,
  creation:creations.find(c=>c.memberId===m.id&&c.generation===m.generation+1),
  onboarding:onboarding.find(x=>x.memberId===m.id),lane:lanes.find(x=>x.member===m.id),
  projectRegistered:typeof providerId==='string'&&!!providerId,leadOwnerId});
 return {...m,chatBinding,enrollmentStatus};
}
