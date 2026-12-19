// Registration is an enrollment proposal, never a provider authorization.
export function createTeamChatEnrollment({registry,members,execution,authorizeProject,clock=Date.now}={}){
 if(!registry||!members||!execution||typeof authorizeProject!=='function')throw Error('chat_enrollment_dependencies_required');
 return {
  async prepare(projectKey,{memberId,url,expectedGeneration}={}){
   if(await authorizeProject(projectKey)!==true)throw Error('project_not_authorized');
   const m=members.get(projectKey,memberId);
   if(!m||m.generation!==expectedGeneration||(m.state!=='unbound'&&!(m.state==='replacement_pending'&&members.hasIdleReplacement?.(projectKey,memberId,expectedGeneration)===true))||m.task_id!==null||m.session_key||execution.active(projectKey,memberId))throw Error('employee_not_ready_for_enrollment');
   const chat=registry.registerChat({projectKey,memberId,memberLabel:m.role,generation:m.generation+1,url,createdAt:clock()});
   return {chatId:chat.chat_id,memberId,generation:chat.generation,desiredTitle:chat.desired_title,url:chat.url,state:'pending_verification',authorizationVerified:false};
  },
  async list(projectKey){
   if(await authorizeProject(projectKey)!==true)throw Error('project_not_authorized');
   if(!registry.listProjects().some(p=>p.project_key===projectKey))return [];
   return registry.list(projectKey).map(c=>({chatId:c.chat_id,memberId:c.member_id,generation:c.generation,desiredTitle:c.desired_title,state:c.state,verifiedAt:registry.verification(projectKey,c.chat_id)?.verified_at??null}));
  }
 };
}
