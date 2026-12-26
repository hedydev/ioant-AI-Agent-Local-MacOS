const labels={
 assistant_review:'等待 CEO 助理审核',assistant_hold:'CEO 助理暂缓，尚未招聘',lead_review:'等待 Lead 审核',lead_pending:'正在核对 Lead 回执',lead_hold:'Lead 未确认接替，尚未招聘',
 lead_not_sent:'未发给 Lead，请检查会话与额度',no_capacity:'团队名额已满，尚未招聘',
 recruiting:'正在招聘同岗位员工',enrolling:'正在核验 Instant、绑定并办理入职',
 creation_not_sent:'新会话未提交，请到新员工详情继续入职',
 receiving:'等待新员工签收',receipt_pending:'正在核对签收回执',
 handoff_not_sent:'交接资料未送达，请核对新员工会话',ack_unverified:'未核实签收，请查看新员工回复',
 reporting:'正在向 Lead 汇报接手情况',report_pending:'正在核对汇报回执',
 received:'新员工已签收，可继续沟通。原会话已保留',
 needs_reconciliation:'新员工已签收。旧任务或操作待核对，尚未切换执行人',
 scope_changed:'人员绑定或任务已变化，交接已暂停',needs_review:'状态未核实，请先核对会话和入职记录'
};
const bound=m=>m.chatBinding?.state==='bound'&&['idle','working','waiting'].includes(m.state);
export function renderSuccession({node,body,b,m,confirm,current,submit,refresh}){
 const rows=(b.successions??[]).filter(r=>r.memberId===m.id&&r.generation===m.generation||r.successorId===m.id||r.leadId===m.id);
 const own=rows.find(r=>r.memberId===m.id);
 const lead=b.members.find(x=>x.role==='lead'&&bound(x)&&b.onboarding?.some(o=>o.memberId===x.id&&o.generation===x.generation&&o.ready));
 const task=m.task_id?b.tasks?.find(t=>t.id===m.task_id):null;
 const assistant=b.assistantSuccessionConfigured===true;
 const route=assistant?'startAssistantSuccession':'startLeadSuccession';
 const available=assistant?b.assistantSuccessionAvailable:b.leadSuccessionAvailable;
 const canStart=(!own||own.retryable)&&available&&b.operatorControls?.[route]&&
  m.role!=='lead'&&b.roleDetails?.[m.role]&&bound(m)&&(!m.task_id||task)&&!rows.some(r=>r.successorId===m.id&&r.state!=='received');
 if(!rows.length&&!canStart)return;
 const box=node('details',undefined,'employee-detail-extra employee-succession');
 box.open=rows.length>0;
 box.append(node('summary',rows.length?'工作交接 · '+rows.length:'会话异常与工作交接'));
 body.append(box);
 const find=id=>b.members.find(x=>x.id===id)?.name;
 const button=(title,fn)=>{const el=node('button',title);el.type='button';el.onclick=fn;box.append(el);return el;};
 for(const r of rows){
  const line=node('div',undefined,'succession-record');
  line.append(node('strong',(find(r.memberId)??'原员工')+' → '+(find(r.successorId)??'待接替')),
   node('span',labels[r.state]??labels.needs_review));
  if(r.taskId)line.append(node('small',b.tasks?.find(t=>t.id===r.taskId)?.title??r.taskId));
  if(r.reportFailed)line.append(node('small','Lead 尚未确认收到交接摘要，请查看工作聊天。'));
  box.append(line);
 }
 if(rows.length)button('刷新进度',refresh);
 if(!canStart)return;
 if(!lead){box.append(node('p','请先完成本项目 Lead 的会话绑定和入职。'));return;}
 const reason=node('select'),note=node('textarea'),line=node('label','交接原因');
 for(const [key,title] of [['chat_full','单个 Chat 已到长度上限'],['chat_error','当前 Chat 持续出错']]){
  const option=node('option',title);option.value=key;reason.append(option);
 }
 line.append(reason);
 note.maxLength=360;note.rows=3;note.placeholder=task?'补充最近进展、文件或未解决问题（选填）':'填写需要续接的工作和进度，最多 360 字';
 const field=node('label',assistant?'给 CEO 助理和新员工的交接说明':'给 '+lead.name+' 和新员工的交接说明');field.append(note);
 box.append(line,field,node('small','账号额度用尽时请等待恢复。仅交接任务摘要、检查结果和你的说明，不复制历史聊天与执行权限。'));
 const status=node('p');status.setAttribute('role','status');
 let pending=false;
 const action=button(assistant?'交给 CEO 助理接替':'交给 Lead 接替',async()=>{
  if(pending||!current())return;
  if(!task&&!note.value.trim()){status.textContent='当前没有任务记录，请补充接手内容。';note.focus();return;}
  const input={memberId:m.id,expectedGeneration:m.generation,leadId:lead.id,leadGeneration:lead.generation,
   taskId:task?.id??null,taskRevision:task?.revision??null,reason:reason.value,note:note.value.trim(),confirm:true,
   ...(own?{retryOf:own.successorId}:{})};
  pending=true;action.disabled=true;
  try{
   if(!await confirm((assistant?'请 CEO 助理审核 ':'请 '+lead.name+' 审核 ')+m.name+' 的交接。通过后将占用一个团队名额，创建并绑定新 Instant 会话。新员工签收后仅向 Lead 汇报项目交接结果。旧会话保留，正在执行的任务仍需核对。',{title:assistant?'交给 CEO 助理接替':'交给 Lead 接替',approveLabel:'确认交接'}))return;
   if(!current())return;
   status.textContent='正在登记交接…';
   await submit(input,status,route);
  }finally{pending=false;action.disabled=false;}
 });
 box.append(status);
}
