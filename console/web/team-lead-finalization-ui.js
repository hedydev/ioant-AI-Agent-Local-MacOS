const labels={finalized:'Lead 已确认定稿，尚未派发。',revise:'Lead 要求修改，保留讨论状态。',
 plan_feedback_required:'反馈有变化，不能定稿。',plan_review_snapshot_changed:'反馈有变化，请用新材料重新核对。',
 plan_version_conflict:'当前计划已改版，旧回执未生效。',plan_assignee_changed:'成员绑定有变化，不能定稿。',
 plan_lock_reply_invalid:'Lead 回复格式不符合要求，未定稿。'};
const el=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};
export function renderLeadFinalization(root,room,{api,refresh,status,active}){
 const review=room.finalization;
 if(!room.invitationsEnabled||!review)return;
 const pending=['running','uncertain'].includes(review.state);
 if(room.state==='finalized'&&!pending){root.append(el('p','已定稿 · 尚未派发'));return;}
 const part=el('section','');
 part.append(el('h3','Lead 定稿'));
 if(review.outcome)part.append(el('p',labels[review.outcome]??'Lead 尚未定稿。'));
 if(review.note)part.append(el('p',review.note));
 if(!pending&&(!review.eligible||review.state==='settled')){
  if(!review.outcome)part.append(el('p','该版所有员工接受且 Lead 空闲后，可以请 Lead 核对定稿。'));
  root.append(part);return;
 }
 if(pending&&review.version!==room.version)part.append(el('p','第 '+review.version+' 版待核对；旧回执不会修改当前版本。'));
 if(review.state==='uncertain')part.append(el('p','送达未确认，请核对，不要重发。'));
 const button=el('button',pending?'核对 Lead 定稿回复':'请 Lead 核对定稿');
 button.type='button';
 button.onclick=async()=>{
  if(button.disabled||!active())return;
  button.disabled=true;
  try{
   const value=await api(pending?'reconcileLeadPlanFinalization':'sendLeadPlanFinalization',{
    id:room.requestId,requestRevision:room.requestRevision,version:pending?review.version:room.version,
    ...(pending?{operationId:review.operationId}:{})
   });
   if(active()){status.textContent=labels[value.outcome]??({blocked:'Lead 暂不可用。',running:'等待 Lead 回复。',uncertain:'结果不确定，仅可核对。'}[value.state]??'');await refresh();}
  }catch(e){if(active())status.textContent='没有定稿：'+(labels[e.message]??e.message);}
  finally{button.disabled=false;}
 };
 part.append(button);root.append(part);
}
