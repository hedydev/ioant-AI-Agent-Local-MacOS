import {createHash} from 'node:crypto';
// Stable slot identities allow the same explicitly confirmed plan to resume.
export function groupRecruitmentPlan({projectKey,template,operationId,talentCatalog}){
 if(typeof operationId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(operationId))throw Error('invalid_provision_id');
 const slots=template.slots.map(slot=>{
  const talent=talentCatalog.get(slot.role);if(!talent)throw Error('talent_template_missing');
  const h=createHash('sha256').update(JSON.stringify([projectKey,template.id,template.revision,operationId,slot.id])).digest('hex');
  const memberId=[h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join('-');
  return {...slot,memberId,talent,name:(projectKey.slice(0,40)+' '+slot.role.slice(0,32)+' '+slot.id.slice(0,12)+' '+h.slice(0,8)).slice(0,100)};
 });
 const ordered=[],remaining=[...slots];
 while(remaining.length){
  const i=remaining.findIndex(s=>s.superior===null||ordered.some(p=>p.id===s.superior));
  if(i<0)throw Error('invalid_team_template');
  ordered.push(remaining.splice(i,1)[0]);
 }
 return ordered;
}
export async function recruitGroup({projectKey,plan,service}){
 const b=await service.board(projectKey),ids=new Set(plan.map(s=>s.memberId));
 if(b.members.some(m=>!ids.has(m.id)))throw Error('existing_team_requires_supplement');
 for(const m of b.members){const s=plan.find(s=>s.memberId===m.id);if(m.role!==s.role||m.name!==s.name)throw Error('member_provision_conflict');}
 const missing=plan.filter(s=>!b.members.some(m=>m.id===s.memberId));
 if(missing.length>b.staffingCapacity.max-b.staffingCapacity.reserved-b.members.length)throw Error('staffing_capacity_exceeded');
 for(const s of plan)await service.recruitTalent(projectKey,{template:s.talent,name:s.name,provisionId:s.memberId});
 for(const s of plan){
  const superior=s.superior===null?null:plan.find(p=>p.id===s.superior).memberId;
  await service.setDirectSuperior(projectKey,{subordinate:s.memberId,superior});
 }
 return {members:plan.map(s=>({slotId:s.id,memberId:s.memberId,role:s.role})),created:missing.length};
}
