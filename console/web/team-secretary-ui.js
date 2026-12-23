// Global owner inbox: exact project/revision/digest, explicit human decision.
// All employee summaries and worker reports are treated as text, never markup.
const states={awaiting_review:'待审核',queued:'已排队',running:'执行中',reported:'已回执 · 未验收',accepted:'已验收',declined:'已拒绝',uncertain:'执行不确定'};
const types={'reason.text':'文本分析','reason.visual':'视觉分析','review.delivery':'交付复核'};
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
export function bindSecretaryInbox({request,confirm}){
 const root=document.querySelector('#secretaryRows'),status=document.querySelector('#secretaryStatus'),refreshButton=document.querySelector('#refreshSecretary');
 let busy=false,projectCycle=0;
 const projectRoot=document.querySelector('#projectSecretaryCard');
 function settingsCard(project,flags,onSaved){
  const box=el('article',undefined,'card secretary-settings');box.append(el('h3','Dot · CEO 助理'));
  const worker=flags.workerState==='recent'?'近期轮询已确认':flags.workerState==='stale'?'轮询已超时':'尚未观察到轮询';
  box.append(el('p',worker+(flags.lastPollAt?' · '+new Date(flags.lastPollAt).toLocaleTimeString():''),'muted'));
  const counts=flags.counts??{};box.append(el('p',`待审 ${counts.awaiting_review??0} · 排队 ${counts.queued??0} · 执行 ${counts.running??0} · 不确定 ${counts.uncertain??0}`));
  const status=el('p',undefined,'muted');status.setAttribute('role','status');
  for(const [key,title,hint] of [['teamEnabled','项目 CEO 助理','允许本项目员工提出助理任务。'],['mcpEnabled','MCP 复杂任务委派','允许项目内认证 MCP 提案；固定 MCP 功能保留原路径。']]){
   const line=el('div',undefined,'actions'),label=el('label'),toggle=el('input');toggle.type='checkbox';toggle.checked=flags[key]===true;toggle.setAttribute('role','switch');label.append(toggle,document.createTextNode(title));line.append(label,el('small',hint,'muted'));box.append(line);
   toggle.onchange=async()=>{const wanted=toggle.checked;toggle.checked=flags[key]===true;toggle.disabled=true;
    if(!await confirm(`${wanted?'开启':'关闭'} ${project.label??project.projectKey} 的${title}？关闭将禁止新任务领取，已经执行的结果仍可回执。`,{title:'项目 CEO 助理权限',approveLabel:wanted?'开启':'关闭'})){toggle.disabled=false;return;}
    try{await request({action:'updateSecretarySettings',projectKey:project.projectKey,expectedRevision:flags.revision,teamEnabled:key==='teamEnabled'?wanted:flags.teamEnabled,mcpEnabled:key==='mcpEnabled'?wanted:flags.mcpEnabled});await onSaved();}
    catch{status.textContent='未确认设置结果，请刷新后再操作。';toggle.disabled=false;}
   };
  }box.append(status);return box;
 }
 async function refreshProject(project){
  const current=++projectCycle;if(!projectRoot)return;
  if(!project){projectRoot.hidden=true;projectRoot.replaceChildren();return;}
  projectRoot.hidden=false;projectRoot.replaceChildren(el('p','正在读取CEO 助理设置…','muted'));
  try{const flags=await request({action:'secretarySettings',projectKey:project.projectKey});if(current!==projectCycle)return;projectRoot.replaceChildren(settingsCard(project,flags,()=>refreshProject(project)));}
  catch{if(current===projectCycle)projectRoot.replaceChildren(el('p','CEO 助理设置暂不可用，请刷新。','muted'));}
 }

 async function refresh(){
  if(busy)return;busy=true;refreshButton.disabled=true;status.textContent='正在读取项目任务…';
  try{
   const snapshot=await request({action:'secretaryDashboard'});root.replaceChildren();
   const projects=Array.isArray(snapshot?.projects)?snapshot.projects:[];
   if(!projects.length)root.append(el('p','当前没有已启用的CEO 助理项目。','muted'));
   for(const p of projects){
    const section=el('section',undefined,'card');section.append(el('h3',p.label??p.projectKey));if(p.settings)section.append(settingsCard(p,p.settings,refresh));
    if(p.unavailable)section.append(el('p','任务队列暂时不可用，请刷新。','muted'));
    else if(!p.rows?.length)section.append(el('p','暂无任务。','muted'));
    for(const row of p.rows??[]){
     const box=el('article',undefined,'card');box.append(el('h4',types[row.action]??'任务'),el('p',states[row.state]??'未知状态','muted'),el('p',row.summary??''),el('small',`任务：${row.task_ref??'—'} · ${row.actor_kind==='owner'?'负责人':'员工'} ${row.actor_kind==='employee'?row.actor_id:''}`));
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
    }root.append(section);
   }
   status.textContent='已更新 · '+new Date(snapshot?.observedAt??Date.now()).toLocaleTimeString();
  }catch{status.textContent='读取失败，保留上次内容。请刷新重试。';}
  finally{busy=false;refreshButton.disabled=false;}
 }
 refreshButton.onclick=refresh;return {refresh,refreshProject};
}
