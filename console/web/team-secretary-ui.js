// Global owner inbox: exact project/revision/digest, explicit human decision.
// All employee summaries and worker reports are treated as text, never markup.
const states={awaiting_review:'待审核',queued:'已排队',running:'执行中',reported:'已回执 · 未验收',accepted:'已验收',declined:'已拒绝',uncertain:'执行不确定'};
const types={'reason.text':'文本分析','reason.visual':'视觉分析','review.delivery':'交付复核'};
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
export function bindSecretaryInbox({request,confirm}){
 const root=document.querySelector('#secretaryRows'),status=document.querySelector('#secretaryStatus'),refreshButton=document.querySelector('#refreshSecretary');
 let busy=false,projectCycle=0,mode='settings',detailTrigger=null,loaded=false;
 const detail=document.querySelector('#secretaryDetails'),overview=document.querySelector('#secretaryOverview');
 const shortcuts=[...document.querySelectorAll('[data-secretary-mode]')];
 const modes={
  settings:['项目助理','按项目查看助理和 MCP 委派能力，配置后才启用。'],
  inbox:['项目助理任务收件箱','复杂任务需要审核；固定查询仍由 MCP 执行。执行回执不等于独立验收。'],
  hr:['招聘与入职','CEO 助理负责人员流程；Leader 提出项目人员需求，原批准和入职回执仍须核验。'],
  incidents:['员工异常巡检','只显示已授权项目的故障证据与会话诊断，不自动重发不确定的任务。']
 };
 function selectMode(next){
  mode=next;document.querySelector('#secretaryDetailsTitle').textContent=modes[mode][0];
  document.querySelector('#secretaryDetailsHint').textContent=modes[mode][1];
  for(const section of root.querySelectorAll('[data-secretary-pane]'))section.hidden=section.dataset.secretaryPane!==mode;
 }
 function openDetails(next,trigger){
  detailTrigger=trigger??shortcuts.find(b=>b.dataset.secretaryMode===next);
  selectMode(next);if(!detail.open)detail.showModal();
  if(!loaded&&!busy)void refresh();
 }
 for(const button of shortcuts)button.onclick=()=>openDetails(button.dataset.secretaryMode,button);
 document.querySelector('#closeSecretaryDetails').onclick=()=>detail.close();
 detail.addEventListener('close',()=>{if(detailTrigger?.isConnected)detailTrigger.focus({preventScroll:true});});
 window.addEventListener('hashchange',()=>{if(detail.open&&location.hash!=='#secretary')detail.close();});
 function setSummary(projects){
  const count=(key,value,unknown)=>document.querySelector('[data-secretary-count="'+key+'"]').textContent=unknown?'数据不全':String(value);
  count('settings',projects.filter(p=>p.settings?.teamEnabled===true||p.settings?.mcpEnabled===true).length+' 启用',projects.some(p=>p.unavailable||!p.settings));
  count('inbox',projects.reduce((n,p)=>n+(p.rows??[]).filter(r=>r.state==='awaiting_review').length,0)+' 待审',projects.some(p=>p.unavailable));
  count('hr',projects.reduce((n,p)=>n+(p.hr?.requests??[]).length+(p.hr?.onboarding??[]).length,0)+' 待跟进',projects.some(p=>p.unavailable||!p.hr));
  count('incidents',projects.reduce((n,p)=>n+(p.incidents?.rows??[]).filter(r=>!['attachment_read_verified','node_recovered','receipt_verified','not_submitted_verified'].includes(r.state)).length+(p.incidents?.chatDiagnostics??[]).filter(r=>r.state!=='verified').length,0)+' 待核对',projects.some(p=>p.unavailable||!p.incidents));
 }
 const projectRoot=document.querySelector('#projectSecretaryCard');
 const capabilityDetails=[
  ['teamEnabled','项目 CEO 助理','允许本项目员工向 CEO 助理申请复杂问题分析、交付复核和异常协调；项目故障巡检随此项启用。实际任务仍遵循项目授权和审核。'],
  ['mcpEnabled','MCP 复杂任务委派','允许经认证的项目 MCP 文本分析请求进入 CEO 助理工作队列。仅已明确授权的只读分析可自动排队；实际系统操作、外部写入和权限变更不由此能力授权。固定查询仍走原 MCP。']
 ];
 let capabilityDialog=null,capabilityPending=null,focusProject='';
 function ensureCapabilityDialog(){
  if(capabilityDialog)return capabilityDialog;
  const d=el('dialog',undefined,'secretary-capabilities-dialog');d.id='secretaryCapabilities';d.setAttribute('aria-labelledby','secretaryCapabilityTitle');
  const close=el('button','关闭');close.type='button';close.dataset.teamDialogClose='true';close.setAttribute('aria-label','关闭弹窗');close.onclick=()=>{if(!capabilityPending?.saving)d.close('cancelled');};
  const title=el('h2','CEO 助理能力设置');title.id='secretaryCapabilityTitle';
  const subtitle=el('p','','muted'),form=el('form'),fields={};
  for(const [key,name,hint] of capabilityDetails){
   const row=el('label',undefined,'secretary-capability-option'),check=el('input');check.type='checkbox';check.name=key;
   const copy=el('span',undefined,'secretary-capability-copy');copy.append(el('strong',name),el('small',hint,'muted'));row.append(check,copy);form.append(row);fields[key]=check;
  }
  const note=el('p','取消或关闭弹框不会改变设置。关闭能力会禁止新任务领取，已执行结果仍可回执。','muted');
  const message=el('p',undefined,'secretary-capability-message');message.setAttribute('role','status');
  const actions=el('div',undefined,'actions secretary-capability-actions'),cancel=el('button','取消'),save=el('button','确认保存');
  cancel.type='button';save.type='submit';cancel.onclick=()=>{if(!capabilityPending?.saving)d.close('cancelled');};actions.append(cancel,save);form.append(note,message,actions);d.append(close,title,subtitle,form);document.body.append(d);
  d.addEventListener('cancel',e=>{if(capabilityPending?.saving)e.preventDefault();});
  d.addEventListener('close',()=>{const p=capabilityPending;capabilityPending=null;if(p?.trigger?.isConnected)p.trigger.focus({preventScroll:true});});
  window.addEventListener('hashchange',()=>{if(d.open&&!capabilityPending?.saving&&location.hash!=='#secretary')d.close('scope_changed');});
  form.onsubmit=async event=>{
   event.preventDefault();const p=capabilityPending;if(!p||p.saving||location.hash!=='#secretary')return;
   const next={teamEnabled:fields.teamEnabled.checked,mcpEnabled:fields.mcpEnabled.checked};
   if(next.teamEnabled===p.flags.teamEnabled&&next.mcpEnabled===p.flags.mcpEnabled){d.close('unchanged');return;}
   p.saving=true;save.disabled=cancel.disabled=close.disabled=true;for(const c of Object.values(fields))c.disabled=true;message.textContent='正在保存…';
   try{
    await request({action:'updateSecretarySettings',projectKey:p.project.projectKey,expectedRevision:p.flags.revision,...next});
    d.close('saved');await p.onSaved();
   }catch{
    p.saving=false;message.textContent='保存结果未确认，请关闭后刷新，再核对当前权限。';save.disabled=true;cancel.disabled=close.disabled=false;
   }
  };
  capabilityDialog={d,subtitle,form,fields,message,save,cancel,close};return capabilityDialog;
 }
 function openCapabilities(project,flags,onSaved,trigger){
  const v=ensureCapabilityDialog();if(v.d.open||location.hash!=='#secretary')return;
  capabilityPending={project,flags,onSaved,trigger,saving:false};
  v.subtitle.textContent='项目：'+(project.label??project.projectKey);
  for(const [key,c] of Object.entries(v.fields)){c.checked=flags[key]===true;c.disabled=false;}
  v.message.textContent='';v.save.disabled=v.cancel.disabled=v.close.disabled=false;v.d.showModal();v.fields.teamEnabled.focus({preventScroll:true});
 }
 function settingsCard(project,flags,onSaved,{editable=false}={}){
  const box=el('div',undefined,'secretary-settings');box.dataset.secretaryProject=project.projectKey;
  const header=el('div',undefined,'secretary-settings-header');header.append(el('h3','Dot · CEO 助理'));
  const button=el('button',editable?'配置能力':(flags.teamEnabled||flags.mcpEnabled?'查看助理':'开启助理'),'secretary-status-button');button.type='button';
  if(editable){button.setAttribute('aria-haspopup','dialog');button.onclick=()=>openCapabilities(project,flags,onSaved,button);}
  else button.onclick=()=>{focusProject=project.projectKey;location.hash='#secretary';};
  header.append(button);box.append(header);
  const chips=el('div',undefined,'secretary-setting-chips');
  for(const [key,title] of capabilityDetails){const chip=el('span',title+'：'+(flags[key]===true?'已开启':'未开启'),'secretary-setting-chip');chip.dataset.enabled=String(flags[key]===true);chips.append(chip);}box.append(chips);
  const worker=flags.workerState==='recent'?'近5分钟已轮询':flags.workerState==='stale'?'近5分钟无轮询':'尚未观察到轮询';
  const counts=flags.counts??{};const meta=el('p',worker+(flags.lastPollAt?' · '+new Date(flags.lastPollAt).toLocaleTimeString():'')+` · 待审 ${counts.awaiting_review??0} · 排队 ${counts.queued??0} · 执行 ${counts.running??0} · 已回复 ${counts.reported??0} · 不确定 ${counts.uncertain??0}`,'muted secretary-setting-meta');box.append(meta);
  return box;
 }
 async function refreshProject(project){
  const current=++projectCycle;if(!projectRoot)return;
  if(!project){projectRoot.hidden=true;projectRoot.replaceChildren();return;}
  projectRoot.hidden=false;projectRoot.replaceChildren(el('p','正在读取CEO 助理设置…','muted'));
  try{const flags=await request({action:'secretarySettings',projectKey:project.projectKey});if(current!==projectCycle)return;projectRoot.replaceChildren(settingsCard(project,flags,()=>refreshProject(project)));}
  catch{if(current===projectCycle)projectRoot.replaceChildren(el('p','CEO 助理设置暂不可用，请刷新。','muted'));}
 }

 async function refresh(){
  if(busy)return;busy=true;refreshButton.disabled=true;status.textContent='正在读取项目任务…';overview.textContent='正在刷新…';
  try{
   const snapshot=await request({action:'secretaryDashboard'});root.replaceChildren();
   const projects=Array.isArray(snapshot?.projects)?snapshot.projects:[];
   const panes={};
   for(const key of Object.keys(modes)){const pane=el('div');pane.dataset.secretaryPane=key;panes[key]=pane;root.append(pane);if(!projects.length)pane.append(el('p','当前没有可查看的 CEO 助理项目。','muted'));}
   setSummary(projects);
   for(const p of projects){
    const group=key=>{const section=el('section',undefined,'secretary-detail-section');section.append(el('h3',p.label??p.projectKey));panes[key].append(section);return section;};
    const settings=group('settings');if(p.settings)settings.append(settingsCard(p,p.settings,refresh,{editable:true}));else settings.append(el('p','助理设置暂不可用。','muted'));
    const incidents=group('incidents');const section=group('inbox');const hrSection=group('hr');
    if(p.hr){const hr=el('div',undefined,'secretary-incidents');hr.append(el('h4','招聘与入职 · CEO 助理'),el('p',p.hr.enabled?'人员申请、核验、入职与交接由助理协调；Leader 提报项目人员缺口。':'本项目助理未启用，不自动办理人员事务。','muted'));
     const submitHr=async(action,input,button,label)=>{if(busy||!await confirm(label,{title:'CEO 助理人员流程',approveLabel:'确认'}))return;if(busy)return;busy=true;button.disabled=true;
      try{await request({action,projectKey:p.projectKey,...input});status.textContent='已登记，等待真实入职回执。';}
      catch{status.textContent='未确认操作，请核对原回执，勿重试。';}
      finally{busy=false;button.disabled=false;await refresh();}};
     for(const r of p.hr.requests??[]){
      const card=el('div',undefined,'secretary-incident');card.append(el('p',r.role+' × '+r.count+' · '+(r.approved?'已有批准，待核对办理':'待负责人批准')));
      for(const slot of r.slots??[])if(slot.action==='prepare_enrollment'&&p.hr.enabled){const button=el('button','办理入职');button.type='button';button.onclick=()=>submitHr('advanceApprovedAssistantEnrollment',{requestId:r.id,slot:slot.slot,memberId:slot.memberId,expectedGeneration:slot.generation,confirm:true},button,'办理已批准槽位 '+r.role+' 的入职，只创建当前代会话一次？');card.append(button);}
      hr.append(card);
     }
     for(const r of p.hr.successionReviews??[]){
      const card=el('div',undefined,'secretary-incident');card.append(el('p','同岗位接替 · 等待 CEO 助理核对 '+r.memberId,'muted'));
      const material=el('details');material.append(el('summary','只读交接证据'),el('pre',JSON.stringify(r.brief,null,2)));card.append(material);
      const note=el('textarea');note.maxLength=500;note.placeholder='助理核对结论（原工作锁不随人员转移）';card.append(note);
      const review=(decision,label)=>{const button=el('button',label);button.type='button';button.onclick=()=>{if(!note.value.trim()){note.focus();return;}return submitHr('reviewAssistantSuccession',{memberId:r.memberId,expectedGeneration:r.generation,successorId:r.successorId,expectedDigest:r.reviewDigest,decision,note:note.value.trim(),confirm:true},button,label+'：已核对当前员工与交接证据，仍保留原工作锁。');};card.append(button);};
      if(p.hr.enabled){review('prepare','助理核对通过');review('hold','暂缓接替');}hr.append(card);
     }
     for(const r of p.hr.incidents??[])hr.append(el('small',(r.label??r.state??'入职待核对')+' · '+(r.nextAction??'核对原回执'),'muted'));
     for(const r of p.hr.onboarding??[])hr.append(el('small',r.name+' · '+(r.operationId?'核对原入职操作':'待核验入职')+' · '+r.state,'muted'));
     if(!p.hr.requests?.length&&!p.hr.onboarding?.length)hr.append(el('p','暂无待处理人员事项。','muted'));hrSection.append(hr);
    }else hrSection.append(el('p','人员流程暂不可用。','muted'));
    if(p.incidents){
     const block=el('div',undefined,'secretary-incidents');block.append(el('h4','员工异常巡检'));
     const scan=p.incidents.scan;
     block.append(el('p',p.settings?.teamEnabled!==true?'项目助理未开启，巡检暂停。':scan?.checked_at?'最近巡检 '+new Date(scan.checked_at).toLocaleTimeString()+' · '+(scan.status==='checked'?'已检查本地故障证据':'检查暂不可用'):'等待首次巡检','muted'));
     const labels={message_not_submitted:'消息未提交',message_receipt_unverified:'消息回执未核实',execution_receipt_unverified:'执行回执未核实',dispatch_receipt_unverified:'派工回执未核实',provider_node_unavailable:'员工 Provider API 节点异常',bridge_transport_unavailable:'员工普通 Chrome 通道断开',attachment_receipt_unverified:'员工附件回执未核实'};
     for(const incident of p.incidents.rows??[]){
      const row=el('div',undefined,'secretary-incident');row.style.overflowWrap='anywhere';row.append(el('p',labels[incident.code]??'待核实异常'),el('small',`员工 ${incident.member} · 代次 ${incident.generation} · ${incident.state==='attachment_read_verified'?'合成图片读取已验证':incident.state==='attachment_read_reported'?'员工报告已阅读，未独立验证内容':incident.state==='node_recovered'?(incident.code==='bridge_transport_unavailable'?'Bridge 连接已恢复，账号仍待核验':'原节点已恢复'):incident.state==='receipt_verified'?'原回执已核实':incident.state==='not_submitted_verified'?'确认未提交，未自动重发':'待核实，不重复发送'} · ${incident.source==='provider_node'?'节点 '+incident.reference:'回执查询 '+incident.attempts+' 次'}`,'muted'));
      if(incident.checked_at)row.append(el('p','最近核对 '+new Date(incident.checked_at).toLocaleTimeString(),'muted'));
      block.append(row);
     }
     for(const c of p.incidents.chatDiagnostics??[]){
      if(c.state==='verified')continue;
      const label=c.state==='missing'?(c.missing_count>=2?'原节点连续两次未找到登记会话':'原节点一次未找到会话，待复核'):'会话状态未知';
      const advice={not_applicable:'不启动交接',old_work_unsettled:'原任务或执行锁未核对，禁止移交',lead_unavailable:'Lead 或交接权限未就绪',review_handoff:'可核对 Lead 接替方案；未自动招聘'}[c.handoff];
      const line=el('div',undefined,'secretary-incident');line.style.overflowWrap='anywhere';line.append(el('p',label),el('small',`员工 ${c.member} · 代次 ${c.generation} · 节点 ${c.node} · ${advice??''} · 核对于 ${new Date(c.checked_at).toLocaleTimeString()}`,'muted'));block.append(line);
     }
     if(!p.incidents.rows?.length&&!p.incidents.chatDiagnostics?.some(c=>c.state!=='verified'))block.append(el('p','暂无已记录异常。','muted'));
     incidents.append(block);
    }else incidents.append(el('p','巡检信息暂不可用。','muted'));
    if(p.unavailable)section.append(el('p','任务队列暂时不可用，请刷新。','muted'));
    else if(!p.rows?.length)section.append(el('p','暂无任务。','muted'));
    for(const row of p.rows??[]){
     const box=el('article',undefined,'secretary-task-row');box.append(el('h4',types[row.action]??'任务'),el('p',states[row.state]??'未知状态','muted'),el('p',row.summary??''),el('small',`任务：${row.task_ref??'—'} · ${row.actor_kind==='owner'?'负责人':row.actor_kind==='mcp_client'?'MCP 独立连接':'员工'} ${['employee','mcp_client'].includes(row.actor_kind)?row.actor_id:''}`));
     if(Number.isFinite(row.updated_at))box.append(el('small',`更新 ${new Date(row.updated_at).toLocaleString()} · ${row.channel==='mcp'?'MCP': '团队'} · rev ${row.revision}`,'muted'));
     if(row.input_text){const material=el('details');material.append(el('summary','审核输入材料'),el('pre',row.input_text),el('small',row.input_digest,'muted'));box.append(material);}
     if(row.report)box.append(el('p',row.report),el('small',`证据摘要：${row.evidence_digest??'—'}`,'muted'));
     if(row.state==='awaiting_review'){
      const actions=el('div',undefined,'actions');
      for(const [approve,label] of [[true,'批准任务'],[false,'拒绝']]){
       const button=el('button',label);button.type='button';
       button.onclick=async()=>{
        if(busy||!await confirm(`${label}「${p.label??p.projectKey}」中的申请？\n${row.summary}${row.input_text?'\n输入材料已绑定至此申请，审核前请查看。':''}`,{title:'助理任务审核',approveLabel:label}))return;
        if(busy)return;busy=true;button.disabled=true;refreshButton.disabled=true;status.textContent='正在提交审核…';
        try{await request({action:'secretaryReview',projectKey:p.projectKey,id:row.id,expectedRevision:row.revision,requestDigest:row.request_digest,approve});}
        catch{status.textContent='未确认审核结果，请刷新状态后再操作。';button.disabled=false;refreshButton.disabled=false;busy=false;return;}
        busy=false;await refresh();
       };actions.append(button);
      }box.append(actions);
     }section.append(box);
    }
   }
   loaded=true;selectMode(mode);
   status.textContent='已更新 · '+new Date(snapshot?.observedAt??Date.now()).toLocaleTimeString();
   overview.textContent=status.textContent;
   if(focusProject&&location.hash==='#secretary'){openDetails('settings');const target=[...root.querySelectorAll('[data-secretary-project]')].find(n=>n.dataset.secretaryProject===focusProject);target?.scrollIntoView({block:'nearest'});target?.querySelector('button')?.focus({preventScroll:true});focusProject='';}
  }catch{status.textContent='读取失败，保留上次内容。请刷新重试。';overview.textContent='刷新失败 · '+(loaded?'保留上次数据':'尚无数据');}
  finally{busy=false;refreshButton.disabled=false;}
 }
 refreshButton.onclick=refresh;return {refresh,refreshProject};
}
