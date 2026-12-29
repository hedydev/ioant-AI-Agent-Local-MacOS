const stateLabels={reserved:'待发送',running:'等待回复',uncertain:'送达未确认，只能核对',settled:'已核对',
 cancelled:'未发送',not_submitted:'明确未提交，可重试',retry_limit:'未提交重试已达上限',correction_ready:'已回执，尚无有效反馈',correction_limit:'再次征询已达上限',blocked:'员工会话忙碌或未就绪'};
const outcomes={imported:'反馈已回填',invalid_reply:'回复不符合约定，未回填；可在群里手动反馈',
 existing_feedback:'已有反馈，未覆盖',stale_plan:'旧版回复已核对，未更新当前版本'};
const el=(tag,text)=>{
 const node=document.createElement(tag);
 if(text!==undefined)node.textContent=text;
 return node;
};

export function renderPlanInvitationActions(root,room,{api,refresh,status,active}){
 root.replaceChildren();
 if(!room.invitationsEnabled)return;
 const base={id:room.requestId,requestRevision:room.requestRevision};
 const current=new Map(room.invitations.map(l=>[l.memberId,l]));
 const reviewed=new Set(room.feedback.map(r=>r.memberId));
 const eligible=new Set(room.assignedMemberIds);
 const append=(name,request,invite,isLead=false)=>{
  const row=el('p'), checking=['running','uncertain'].includes(invite?.state);
  row.append(el('span',name+' · '+(stateLabels[invite?.state]??'尚未邀请')+' '));
  if(checking||['reserved','cancelled','not_submitted','correction_ready',undefined].includes(invite?.state)&&room.state==='discussion'){
   const button=el('button',checking?'核对回复':invite?.state==='not_submitted'?'重新邀请（原请求未提交）':invite?.state==='correction_ready'?'重新征询（尚无有效反馈）':isLead?'请 Lead 确认自己的分工':'请员工评估');
   button.type='button';
   button.onclick=async()=>{
    if(!active()||button.disabled)return;
    button.disabled=true;
    try{
     const action=checking?'reconcilePlanInvitation':'sendPlanInvitation';
     const r=await api(action,{...base,...request,...(checking?{invitationId:invite.invitationId}:{})});
     if(active()){status.textContent=outcomes[r.outcome]??stateLabels[r.state]??'';await refresh();}
    }catch(e){if(active())status.textContent='未能完成：'+e.message;}
    finally{button.disabled=false;}
   };
   row.append(button);
  }
  root.append(row);
 };
 root.append(el('h3','向员工征询分工意见'));
 for(const e of room.recovery??[])append(e.name+'（第 '+e.version+' 版）',{memberId:e.memberId,version:e.version},e);
 for(const m of room.participants){
  const old=current.get(m.id);
  if(!eligible.has(m.id)||!old&&(reviewed.has(m.id)||room.state!=='discussion'))continue;
  append(m.name,{memberId:m.id,version:room.version},old,m.role==='lead');
 }
}
