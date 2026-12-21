import {createHandoffSignoffPanel} from './team-chat-handoff-signoff-ui.js';
const blockers={
 old_work_unsettled:'旧会话的消息或执行回执仍未核对',
 task_scope_unverified:'任务归属尚未核实',
 active_task_requires_manual_reconcile:'现有任务仍未结案，需 Lead 核对后续安排',
 task_snapshot_changed:'任务版本已变化',
 code_or_acceptance_unverified:'没有足以确认当前代码版本或已验收结果的证据',
 uncommitted_changes:'工作树仍有未提交的修改'
};
const states={passed:'通过',failed:'失败',unverified:'未核验'};
export function handoffPackageLines(p,name){
 const task=p.task,code=p.code;
 return [
  p.status==='reviewed_copy_ready'?'工作交接单 · 已人工核对':'工作交接单 · 内部草稿，不能作为接手授权',
  '项目：'+p.projectKey,'原员工：'+name+'（Chat 绑定第 '+p.generation+' 代）',
  task?'任务：'+task.title+' · '+task.id+' · 版本 '+task.revision+' · '+task.state:'任务：没有已关联任务',
  ...(task?.acceptanceEvidenceId?['验收记录：'+task.acceptanceEvidenceId]:[]),
  code?.state==='verified'?'工作树分支：'+code.branch+' · 基准：'+code.baseCommit+' · 已核实 HEAD：'+code.commit:
   code?.state==='not_applicable'?'代码版本：不适用':'代码版本：未核验，不据此继续开发',
  ...(code?.state==='verified'?['工作树：'+(code.clean?'干净':'有未提交变更'),
   '该提交的测试记录：'+(states[code.test]??'未核验')+(code.testEvidenceId?' · '+code.testEvidenceId:'')]:[]),
  '原会话最后一次已确认回复：'+(Number.isSafeInteger(p.lastConfirmedAt)?new Date(p.lastConfirmedAt).toLocaleString('zh-CN'):'未记录'),
  ...p.blockers.map(code=>'待处理：'+(blockers[code]??'需要人工核对')),
  p.status==='reviewed_copy_ready'?'下一步：由 Lead 在正确项目中新开或核对接收 Chat，确认它看懂交接后再决定是否续做。':
   '下一步：先核对旧回执和上述阻塞，不要重复派发。',
  '这份资料没有变更绑定、发送消息或授予执行权限。交接校验值：'+p.digest
 ];
}

export function createHandoffPackagePanel({doc,api,project,isCurrent,card,member,refresh}){
 const panel=doc.createElement('section'),button=doc.createElement('button'),status=doc.createElement('p');
 panel.className='chat-handoff-package';
 button.type='button';button.textContent='生成交接单';status.setAttribute('role','status');
 panel.append(button,status);
 button.onclick=async()=>{
  if(!isCurrent(project))return;
  button.disabled=true;status.textContent='正在核对任务与回执…';
  try{
   const load=()=>api('readChatHandoffPackage',{memberId:card.memberId,expectedGeneration:card.generation,expectedDigest:card.digest});
   const p=await load();
   if(!panel.isConnected||!isCurrent(project))return;
   if(p?.projectKey!==project||p.memberId!==card.memberId||p.generation!==card.generation||p.incidentDigest!==card.digest||
    !['internal_draft','reviewed_copy_ready'].includes(p.status)||!Array.isArray(p.blockers)||p.bindingChanged!==false||p.dispatched!==false)
    throw Error('stale');
   const text=handoffPackageLines(p,member.name).join('\n'),body=doc.createElement('pre');
   body.textContent=text;
   body.className='chat-handoff-text';
   status.textContent='';
   panel.replaceChildren(body,status);
   if(p.status==='reviewed_copy_ready'){
    const copy=doc.createElement('button');copy.type='button';copy.textContent='复制交接单';
    copy.onclick=async()=>{
     if(!isCurrent(project))return;
     copy.disabled=true;
     try{
      const fresh=await load();
      if(!panel.isConnected||!isCurrent(project))return;
      if(fresh?.status!=='reviewed_copy_ready'||fresh.digest!==p.digest)throw Error('stale');
     }catch{status.textContent='交接证据有变化，请重新生成，不复制旧资料。';return;}
     try{await doc.defaultView.navigator.clipboard.writeText(text);status.textContent='已复制，未发送。';}
     catch{status.textContent='资料仍有效，但浏览器未允许写入剪贴板，可手动选中文字。';}
     finally{copy.disabled=false;}
    };panel.append(copy,createHandoffSignoffPanel({doc,api,project,isCurrent,card,pkg:p,refresh}));
   }
  }catch{
   status.textContent='会话或任务状态可能变了，请关闭后刷新再查。';
   button.disabled=false;
  }
 };
 return panel;
}
