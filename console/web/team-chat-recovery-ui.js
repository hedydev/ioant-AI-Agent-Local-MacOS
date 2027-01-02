import {createHandoffPackagePanel} from './team-chat-handoff-ui.js';
const labels={
 message_not_submitted:'未提交到员工 Chat',
 message_receipt_unverified:'Chat 消息回执待核对',
 execution_receipt_unverified:'执行回执待核对',
 dispatch_receipt_unverified:'派工回执待核对'
};
const blockerLabels={
 old_work_unsettled:'旧消息或执行仍未核对。不要重发、换绑或继续派工。',
 task_scope_unverified:'当前任务归属尚未核实。',
 active_task_requires_manual_reconcile:'任务仍未结案。先核对分支、提交、测试与未完成工作。'
};
const stamp=value=>Number.isSafeInteger(value)&&value>0?new Date(value).toLocaleString('zh-CN'):'未记录';

export function renderChatRecoveryCards(root,board,{project,isCurrent,api,refresh}){
 const doc=root.ownerDocument;
 const node=(tag,text,cls)=>{const e=doc.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 const cards=(board?.chatRecoveryCards??[]).filter(v=>v.projectKey===project&&board.members?.some(m=>m.id===v.memberId&&m.generation===v.generation));
 const stages=(board?.signedChatSwitches??[]).filter(s=>board.members?.some(m=>m.id===s.memberId));
 const wasOpen=root.dataset.project===project&&root.querySelector('details')?.open;
 root.dataset.project=project;root.replaceChildren();root.hidden=!cards.length&&!stages.length;
 if(root.hidden)return;
 const list=node('details',undefined,'recovery-disclosure');list.open=Boolean(wasOpen);
 list.append(node('summary','会话核对与交接 · '+(cards.length+stages.length)+' 项'));root.append(list);
 for(const card of cards){
  const member=board.members.find(m=>m.id===card.memberId);
  const row=node('article',undefined,'lobby-row');
  row.append(node('strong',member.name+' · '+(labels[card.findings[0]?.code]??'待核对')),
   node('small',card.currentTask?'任务：'+card.currentTask.title:'未记录当前任务'));
  const details=node('button',card.reviewedAt?'查看核对记录':'查看交接');
  details.type='button';details.onclick=()=>showDetails(card,member);
  row.append(details);list.append(row);
 }
 for(const stage of stages){
  const m=board.members.find(x=>x.id===stage.memberId),row=node('article',undefined,'lobby-row');
  const phase=stage.state==='ready'?'新 Chat 已初始化':stage.state==='initialization_pending'?'等待初始化回执':'旧 Chat 已停用，新 Chat 待初始化';
  const status=node('small');status.setAttribute('role','status');
  row.append(node('strong',m.name+' · '+phase),status);
  if(stage.state!=='ready'){
   const init=node('button',stage.state==='initialization_pending'?'只核对初始化回执':'初始化新 Chat');
   init.type='button';
   init.onclick=async()=>{
    if(!isCurrent(project))return;
    init.disabled=true;
    try{
     const followUp=stage.state==='initialization_pending';
     await(api(followUp?'reconcileEmployeeInitialization':'initializeEmployeeChat',followUp?
      {memberId:stage.memberId,generation:stage.targetGeneration}:
      {memberId:stage.memberId,chatId:stage.targetChatId,expectedGeneration:stage.expectedGeneration}));
     if(isCurrent(project))await refresh();
    }catch{if(isCurrent(project))status.textContent='未确认初始化结果，请先刷新核对。';}
    finally{init.disabled=false;}
   };row.append(init);
  }
  list.append(row);
 }
 function showDetails(card,member){
  if(!isCurrent(project)||doc.querySelector('.chat-recovery-dialog[open]'))return;
  const modal=node('dialog',undefined,'chat-recovery-dialog'),title=node('h2',member.name+' · 交接核对');
  modal.setAttribute('aria-label','交接核对');
  const status=node('p',undefined,'muted');status.setAttribute('role','status');
  const close=node('button','关闭');close.type='button';close.onclick=()=>modal.close();
  const top=node('div',undefined,'projects-head');top.append(title,close);
  const evidence=node('ul');
  for(const f of card.findings)evidence.append(node('li',(labels[f.code]??'待核对')+' · '+stamp(f.at)+' · 回执 '+f.reference));
  modal.append(top,evidence,node('p','最近已确认的私聊回复：'+stamp(card.lastConfirmedAt)),
   node('p','任务：'+(card.currentTask?card.currentTask.title+' · '+card.currentTask.state:'无已关联任务')),
   node('p','原因未证实：不能从这些回执判断是会话用量、长度上限还是网络中断。'),
   node('p','核对记录仅供 Lead 跟进，不代表新 Chat 已签收，也不会自动换绑、重发或派工。'));
  for(const blocker of card.blockers)modal.append(node('p',blockerLabels[blocker]??'需要人工核实。'));
  const pending=card.findings.find(f=>f.source==='owner_work_chat'&&f.code==='message_receipt_unverified');
  if(pending){
   const verify=node('button','核对旧消息回执');verify.type='button';verify.onclick=async()=>{
    if(!isCurrent(project)){modal.close();return;}
    verify.disabled=true;
    try{
     const r=await api('reconcileOwnerWorkChat',{memberId:card.memberId,expectedGeneration:card.generation,messageId:pending.reference});
     if(!isCurrent(project)){modal.close();return;}
     if(r?.id!==pending.reference||r.memberId!==card.memberId||r.generation!==card.generation)throw Error('unverified');
     status.textContent=r.state==='complete'?'已核对到原回复，未重发。':r.state==='not_sent'?'已核对：原消息未发送。':'旧结果仍未确认，不要重发。';
     await refresh();
    }catch{status.textContent='回执暂时无法核对，未重发。';}
    finally{verify.disabled=false;}
   };modal.append(verify);
  }
  if(card.reviewedAt)modal.append(node('p','负责人已核对：'+stamp(card.reviewedAt)));
  else if(!card.blockers.length){
   const confirm=node('button','确认已人工核对');confirm.type='button';confirm.onclick=async()=>{
    if(!isCurrent(project)){modal.close();return;}
    confirm.disabled=true;
    try{
     const r=await api('confirmChatRecoveryReview',{memberId:card.memberId,expectedGeneration:card.generation,expectedDigest:card.digest});
     if(!isCurrent(project)){modal.close();return;}
     if(r?.state!=='reviewed'||r.projectKey!==project||r.memberId!==card.memberId||r.generation!==card.generation||
      r.digest!==card.digest||r.bindingChanged!==false||r.dispatched!==false)throw Error('unverified');
     status.textContent='已记录核对。未换绑、未重发、未派工。';await refresh();
    }catch{status.textContent='无法确认当前状态，请关掉并刷新后重查。';}
   };modal.append(confirm);
  }
  modal.append(createHandoffPackagePanel({doc,api,project,isCurrent,card,member,refresh}),status);
  modal.addEventListener('close',()=>modal.remove(),{once:true});doc.body.append(modal);modal.showModal();
 }
}
