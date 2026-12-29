const labels={draft_created:'分工草案已生成，去工作聊天查看分工群。',blocked:'Lead 暂时无法完成分工。',
 lead_draft_format_invalid:'Lead 回复格式不符，未创建草案。',lead_draft_assignee_invalid:'Lead 提议了名单以外的成员，未创建草案。',
 lead_draft_assignee_changed:'人员状态已变更，未创建草案。',lead_draft_exists:'已有草案，未覆盖。'};
const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
export function renderLeadDraftAction(card,r,board,{api,run,refresh}){
 if(!board.leadPlanDraftEnabled||r.state!=='approved'||r.task_plan)return;
 const open=board.taskPlanReviews?.some(p=>p.requestId===r.id&&p.requestRevision===r.revision);
 const status=board.leadPlanDrafts?.find(p=>p.id===r.id&&p.revision===r.revision);
 if(open){const link=el('a','查看分工群 →');link.href='#work-chat';card.append(link);}
 if(status?.state==='retry_limit'){card.append(el('p','已达三次明确未提交的恢复上限，请先诊断通信。不会自动重发。'));return;}
 if(status?.state==='roster_followup_ready'){if(status.reason)card.append(el('p',status.reason));card.append(el('p','已有新的可用员工，允许重新评估分工，旧回执保留。'));}
 if(status?.state==='settled'){
  if(!open)card.append(el('p',labels[status.outcome]??'未能生成分工草案。'));
  if(status.reason)card.append(el('p',status.reason));
  return;
 }
 const pending=['running','uncertain'].includes(status?.state);
 if(open&&!pending)return;
 const note=el('p',status?.state==='uncertain'?'送达未确认，只核对，不重发。':status?.state==='not_submitted'?'原请求明确未提交，可在同一会话重试一次，不会重复派单。':'仅征询 Lead 分工，不会派单。');
 const button=el('button',pending?'核对 Lead 分工回复':status?.state==='not_submitted'?'重新请求 Lead 分工':status?.state==='roster_followup_ready'?'根据新名单请 Lead 重新分工':'请 Lead 提出分工');
 button.type='button';
 button.onclick=()=>run(async()=>{
  const result=await api(pending?'reconcileLeadPlanDraft':'sendLeadPlanDraft',{
   id:r.id,requestRevision:r.revision,...(pending?{operationId:status.operationId}:{})
  });
  if(result.state==='blocked')note.textContent='Lead 会话忙碌或未完成入职。';
  else await refresh();
 });
 card.append(note,button);
}
