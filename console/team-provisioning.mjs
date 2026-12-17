// Pure provisioning planner. No provider calls or session creation side effects.
export function planTeamProvisioning({projectKey,size,provider,mode='auto',members=[],sessions=[],capabilities={}}={}){
 if(typeof projectKey!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(projectKey)||!Number.isSafeInteger(size)||size<2||size>12||typeof provider!=='string'||!provider||!['auto','reuse','manual'].includes(mode))throw new Error('invalid_team_plan');
 if(!Array.isArray(members)||!Array.isArray(sessions))throw new Error('invalid_inventory');
 const existing=members.filter(m=>m.project_key===projectKey);
 const leadCount=existing.filter(m=>m.role==='lead').length;
 if(leadCount>1||existing.length>size)throw new Error('team_resize_requires_review');
 const roles=[...(!leadCount?['lead']:[]),...Array(Math.max(0,size-existing.length-(!leadCount?1:0))).fill('developer')];
 const available=sessions.filter(s=>s.provider===provider&&s.state==='idle'&&!s.projectKey&&s.authorizationCleared===true&&s.contextCleared===true&&typeof s.id==='string');
 const used=new Set();
 const allocate=()=>{
  if(mode!=='manual'&&capabilities.reuse===true){
   const s=available.find(s=>!used.has(s.id));
   if(s){used.add(s.id);return {action:'reuse_session',sessionId:s.id};}
  }
  if(mode==='auto'&&capabilities.create===true&&capabilities.authorized===true)return {action:'create_session'};
  return {action:'manual_bind',reason:'supported_automatic_session_unavailable'};
 };
 return {projectKey,provider,size,existingCount:existing.length,steps:[
  ...existing.filter(m=>m.state==='unbound'&&!m.session_key&&!m.task_id).map(m=>({memberId:m.id,role:m.role,...allocate()})),
  ...roles.map(role=>({role,createMember:true,...allocate()}))
 ],requiresExecution:true};
}
