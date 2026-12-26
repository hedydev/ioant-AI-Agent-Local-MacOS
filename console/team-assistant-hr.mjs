// Owner-only CEO assistant HR projection. Never treat a role request, a
// message, an incomplete or unknown receipt as permission to create a chat.
export function buildAssistantHrQueue({projectKey,settings,staffing,members,creations=[],readiness=[],incidents=[],successions=[]}){
 const enabled=settings?.teamEnabled===true;
 const staff=members.filter(m=>m.state!=='retired');
 const byId=new Map(staff.map(m=>[m.id,m]));
 const receipts=new Map(readiness.map(r=>[r.memberId,r]));
 const rows=[];
 for(const request of staffing.list(projectKey)){
  if(request.state!=='pending'&&request.state!=='approved')continue;
  const slots=request.state==='approved'?staffing.slots(projectKey,request.id):[];
  rows.push({id:request.id,role:request.role,count:request.count,state:request.state,
   requestBy:request.requester,approved:request.state==='approved',
   slots:slots.map(s=>{
    const member=byId.get(s.member_id),gen=member?.generation??null;
    const operation=member&&creations.find(c=>c.memberId===member.id&&(c.generation===gen||c.generation===gen+1));
    return {slot:s.slot,memberId:member?.id??null,generation:gen,state:member?.state??'reserved',
     operationId:operation?.requestId??null,operationState:operation?.state??null,
     ready:!!member&&receipts.get(member.id)?.generation===gen&&receipts.get(member.id)?.ready===true,
     // Never authorize a duplicate creation if an operation already exists.
     action:!enabled?'paused':!member?'provision_approved_slot':operation?'inspect_original_operation':gen===0&&member.state==='unbound'?'prepare_enrollment':'verify_binding'};
   })});
 }
 const onboarding=staff.flatMap(m=>{
  const r=receipts.get(m.id);if(r?.generation===m.generation&&r?.ready===true)return [];
  const operation=creations.find(c=>c.memberId===m.id&&(c.generation===m.generation||c.generation===m.generation+1));
  return [{memberId:m.id,name:m.name,role:m.role,generation:m.generation,state:m.state,
   operationId:operation?.requestId??null,operationState:operation?.state??null,
   action:!enabled?'paused':operation?'inspect_original_operation':'review_enrollment'}];
 });
 return {projectKey,enabled,responsible:'ceo-assistant',requests:rows,onboarding,
  incidents:incidents.map(r=>({id:r.incidentId,memberId:r.memberId,generation:r.generation,state:r.status?.state,label:r.status?.label,nextAction:r.status?.nextAction,operationId:r.status?.operationId})),
  successions:successions.map(r=>({memberId:r.memberId,generation:r.generation,successorId:r.successorId,state:r.state}))};
}

// Admission is checked against the same durable staffing request + slot
// and authentic current member every time. Existing operation => inspect,
// never start/retry a second creation through this route.
export function approvedAssistantEnrollment({projectKey,settings,staffing,members,creations,input}){
 if(settings?.teamEnabled!==true)throw Error('assistant_hr_disabled');
 const {requestId,slot,memberId,expectedGeneration,confirm}=input??{};
 if(confirm!==true||!Number.isSafeInteger(slot)||slot<0||expectedGeneration!==0||typeof memberId!=='string'||typeof requestId!=='string')throw Error('assistant_hr_scope_invalid');
 const request=staffing.list(projectKey).find(r=>r.id===requestId&&r.state==='approved');
 const assignment=request&&staffing.slots(projectKey,requestId).find(s=>s.slot===slot&&s.member_id===memberId);
 const m=assignment&&members.get(projectKey,memberId);
 if(!m||m.role!==request.role||m.generation!==expectedGeneration||m.state!=='unbound'||m.session_key)throw Error('assistant_hr_scope_invalid');
 if(creations.list(projectKey).some(r=>r.member_id===memberId&&r.generation===expectedGeneration+1))throw Error('assistant_hr_original_operation_exists');
 return {memberId,expectedGeneration,continueEnrollment:true};
}
