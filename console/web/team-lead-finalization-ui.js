const labels={finalized:'Lead 已确认定稿，尚未派发。',revise:'Lead 要求修改，保留讨论状态。',
 plan_feedback_required:'反馈有变化，不能定稿。',plan_review_snapshot_changed:'反馈有变化，请用新材料重新核对。',
 plan_version_conflict:'当前计划已改版，旧回执未生效。',plan_assignee_changed:'成员绑定有变化，不能定稿。',
 plan_lock_reply_invalid:'Lead 回复格式不符合要求，未定稿。',plan_lock_prompt_too_large:'审阅材料超过安全分段上限，未提交定稿。'};
const el=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};
const assignmentLabels={awaiting_feedback:'待确认分工',split:'建议拆分',blocked:'有阻塞',unavailable:'暂无档期',
 assignee_unavailable:'当前会话不可用',assignee_changed:'会话已换绑，须重新确认'};

function renderAssignmentReview(root,room){
 const rows=room.assignmentReview;
 if(room.state!=='discussion'||!rows?.length)return;
 const accepted=rows.filter(r=>r.state==='accepted').length;
 const panel=el('section','');
 panel.append(el('h3','分工确认 · '+accepted+'/'+rows.length));
 if(accepted===rows.length)panel.append(el('p','本版各任务的负责人已确认。尚未派发。'));
 else{
  const list=el('ul','');
  for(const row of rows.filter(r=>r.state!=='accepted'))
   list.append(el('li',(row.name??row.role)+' · '+row.title+'：'+(assignmentLabels[row.state]??'待核对')));
  panel.append(list);
 }
 root.append(panel);
}

export function renderLeadFinalization(root,room,{api,refresh,status,active}){
 renderAssignmentReview(root,room);
 const review=room.finalization;
 if(!room.invitationsEnabled||!review)return;
 const pending=['running','uncertain'].includes(review.state);
 if(room.state==='finalized'&&!pending){root.append(el('p','已定稿 · 尚未派发'));return;}
 const part=el('section','');
 part.append(el('h3','Lead 定稿'));
 if(review.partCount)part.append(el('p','大计划材料：'+(review.partsAccepted??Math.max(0,(review.partIndex??1)-1))+'/'+review.partCount+' 段已签收；全部签收后才进入正式定稿。'));
 if(review.retryPending)part.append(el('p','原定稿消息已明确未提交，可第 '+review.attempt+' 次安全提交同一版审阅材料。'));
 if(review.state==='retry_limit')part.append(el('p','原定稿消息明确未提交，有限重试已耗尽。暂停并检查通信。'));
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
   if(active()){status.textContent=(value.outcome==='part_accepted'?'本段已签收，可继续下一段。':labels[value.outcome])??({blocked:'Lead 暂不可用。',running:'等待 Lead 回复。',uncertain:'结果不确定，仅可核对。',not_submitted:'原消息明确未提交，可安全恢复。',retry_limit:'未提交重试耗尽，暂停。'}[value.state]??'');await refresh();}
  }catch(e){if(active())status.textContent='没有定稿：'+(labels[e.message]??e.message);}
  finally{button.disabled=false;}
 };
 part.append(button);
 if(pending){
  const observed=el('button','核对已收到的修订意见（仅观察）');observed.type='button';
  observed.onclick=async()=>{if(observed.disabled||!active())return;observed.disabled=true;
   try{const v=await api('reviewObservedLeadRevision',{id:room.requestId,requestRevision:room.requestRevision,version:review.version,operationId:review.operationId,confirm:true});
    if(active()){status.textContent=v.outcome==='revise'?'已核对修订意见；尚未定稿。':'未定稿。';await refresh();}
   }catch(e){if(active())status.textContent='未核实修订意见：'+(labels[e.message]??e.message);}finally{observed.disabled=false;}
  };part.append(observed);
 }
 root.append(part);
}

export function renderLeadRevision(root,room,{api,refresh,status,active}){
 const review=room.revisionPlanning;
 if(room.state!=='discussion'||!room.invitationsEnabled||!review)return;
 const pending=['running','uncertain'].includes(review.state);
 if(!pending&&!review.eligible)return;
 const part=el('section','');part.append(el('h3','Lead 修订分工'));
 if(review.pendingCount)part.append(el('p','有 '+review.pendingCount+' 项尚无反馈，仅在明确未提交且重试耗尽后保留原任务进行草案修订。所有新版本仍须实际确认。'));
 const button=el('button',pending?'核对 Lead 修订回复':'请 Lead 修订分工');
 button.type='button';button.onclick=async()=>{
  if(button.disabled||!active())return;button.disabled=true;
  try{
   const result=await api(pending?'reconcileLeadPlanDraft':'sendLeadPlanDraft',{id:room.requestId,requestRevision:room.requestRevision,expectedVersion:room.version,...(pending?{operationId:review.operationId}:{})});
   if(active()){status.textContent=result.outcome==='draft_created'?'新分工草案已创建，等待成员重新确认。':result.outcome==='lead_revision_pending_task_changed'?'原待反馈任务被修改，未采纳修订。':result.state==='uncertain'?'送达未确认，只能核对。':result.state==='blocked'?'Lead 暂不可用。':'等待 Lead 修订回复。';await refresh();}
  }catch(e){if(active())status.textContent='未修订：'+e.message;}
  finally{button.disabled=false;}
 };
 part.append(button);
 if(pending&&review.observedDraftReviewAvailable){
  const observed=el('button','核对已收到的修订草案（仅观察）');observed.type='button';
  observed.onclick=async()=>{if(observed.disabled||!active())return;observed.disabled=true;
   try{const v=await api('reviewObservedLeadRevisionDraft',{id:room.requestId,requestRevision:room.requestRevision,expectedVersion:room.version,operationId:review.operationId,confirm:true});
    if(active()){status.textContent=v.outcome==='draft_created'?'已核对原回复，新草案仍需成员实际确认；未定稿或派工。':'未形成新草案。';await refresh();}
   }catch(e){if(active())status.textContent='未核实原修订草案：'+e.message;}finally{observed.disabled=false;}
  };part.append(observed);
 }
 root.append(part);
}
