export function createTeamStaffingProvision({staffing,members,organization,canProvision=()=>true}={}){
 if(!staffing||!members||!organization)throw Error('staffing_provision_dependencies_required');
 return {run(projectKey,{requestId=null}={}){
  const created=[];
  for(const r of staffing.list(projectKey).filter(r=>r.state==='approved'&&(!requestId||r.id===requestId))){
   if(canProvision(r.role)!==true)continue;
   // Lab owners approve scoped shortages but are not employee graph nodes.
   // Resolve the actual project Lead rather than creating an invalid edge.
   const leaders=members.list(projectKey).filter(m=>m.role==='lead'&&m.state!=='replacement_pending'&&m.state!=='retired');
   const supervisor=leaders.find(m=>m.id===r.requester)??(r.requester==='lab-owner'&&leaders.length===1?leaders[0]:null);
   if(!supervisor)continue; // Keep approved slots reserved; do not create orphans.
   for(const slot of staffing.slots(projectKey,r.id)){
    if(slot.member_id)continue;
    const provisionId='hire-'+r.id+'-'+slot.slot;
    const m=members.create(projectKey,{name:r.role+' '+r.id.slice(0,8)+'-'+(slot.slot+1),role:r.role,provisionId});
    organization.add(projectKey,{superior:supervisor.id,subordinate:m.id,kind:'reporting',scope:'project',priority:100});
    staffing.assign(projectKey,r.id,slot.slot,m.id);
    created.push({requestId:r.id,memberId:m.id,role:m.role,state:m.state});
   }
  }
  return created;
 }};
}
