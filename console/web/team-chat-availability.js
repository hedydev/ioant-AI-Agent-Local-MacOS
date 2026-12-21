export function employeeAvailability(board,member){
 if(!member)return {label:'状态未知',tone:'neutral',busy:false};
 if(member.state==='unbound')return {label:'未绑定',tone:'warning',busy:false};
 const lane=(board?.responseLanes??[]).find(row=>row.member===member.id||row.memberId===member.id);
 if(lane?.state==='uncertain')return {label:'等待核对',tone:'warning',busy:true};
 if(lane||member.state==='working')return {label:'忙碌',tone:'warning',busy:true};
 if(member.state==='replacement_pending')return {label:'待替换',tone:'warning',busy:true};
 if(member.state==='handoff_pending')return {label:'待交接',tone:'warning',busy:true};
 if(member.state==='retired')return {label:'已离任',tone:'neutral',busy:false};
 if(member.state==='waiting')return {label:'等待中',tone:'neutral',busy:false};
 if(member.state==='idle')return {label:'空闲',tone:'success',busy:false};
 return {label:'状态未知',tone:'neutral',busy:false};
}

export function createEmployeeStatusBadge(board,member,doc=document){
 const state=employeeAvailability(board,member),badge=doc.createElement('span');
 badge.className='employee-status-badge';badge.dataset.tone=state.tone;badge.textContent=state.label;
 return badge;
}
