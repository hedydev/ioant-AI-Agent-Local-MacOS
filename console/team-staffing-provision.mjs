export function createTeamStaffingProvision({staffing,members,organization}={}){
 if(!staffing||!members||!organization)throw Error('staffing_provision_dependencies_required');
 return {run(projectKey){
  const created=[];
  for(const r of staffing.list(projectKey).filter(r=>r.state==='approved')){
   for(const slot of staffing.slots(projectKey,r.id)){
    if(slot.member_id)continue;
    const provisionId='hire-'+r.id+'-'+slot.slot;
    const m=members.create(projectKey,{name:r.role+' '+r.id.slice(0,8)+'-'+(slot.slot+1),role:r.role,provisionId});
    organization.add(projectKey,{superior:r.requester,subordinate:m.id,kind:'reporting',scope:'project',priority:100});
    staffing.assign(projectKey,r.id,slot.slot,m.id);
    created.push({requestId:r.id,memberId:m.id,role:m.role,state:m.state});
   }
  }
  return created;
 }};
}
