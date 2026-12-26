const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const time=n=>Number.isFinite(n)?new Date(n).toLocaleString():'—';
const allowedStatus=['待开发','进行中','等待回执','待验收','阻塞','已完成','已暂停','协同','研究完成'];
const allowedPriority=['P0','P1','P2','P3','未排序'];
export function bindCeoWorkbench({request,visible}){
 let rows=[],activity=null,runnerActivity=null,runnerAge=Infinity,runnerRead=0,runnerServerStamp=0,runnerLoading=false,editing=null,loading=false,savePending=false,loaded=false,observed=0;
 const tbody=$('ceoRows'),dialog=$('ceoEdit'),form=$('ceoForm');
 const fill=(node,items)=>{for(const i of items)node.append(new Option(i,i));};
 fill($('ceoFilter'),allowedStatus);fill($('ceoPriority'),allowedPriority);fill($('ceoState'),allowedStatus);
 function paintActivity(){
  const n=$('ceoActivity'),age=activity?Math.max(0,Date.now()-activity.at):Infinity;
  const known=activity&&age<=300000&&Date.now()-observed<=90000;
  const label=known?({working:'最近报告：工作中',waiting:'最近报告：等待回执',idle:'最近报告：空闲',paused:'最近报告：已暂停'}[activity.state]??'状态未知'):'当前活动未知';
  n.dataset.state=known?activity.state:'unknown';n.replaceChildren(el('strong',label),el('span',activity?(' · '+(activity.task_id??'')+' '+activity.note+' · '+time(activity.at)):' · 没有可信的实时工作回报'));
 }
 function paintRunner(){
  const n=$('ceoRunnerActivity'),r=runnerActivity,age=runnerAge+Math.max(0,performance.now()-runnerRead);
  const known=r&&age>=0&&age<15000&&r.state!=='unknown';
  const label=known?({queued:'后台步骤排队',working:'后台步骤执行中',waiting:'后台等待回执',step_succeeded:'后台步骤已通过',step_failed:'后台步骤失败'}[r.state]??'后台步骤状态未知'):'后台步骤状态未知';
  const step=r?({test:'测试',build:'构建',git:'Git',diagnose:'诊断',publish:'发布',receipt:'回执核对',inspect:'检查'}[r.step]??''):'';
  n.dataset.state=known?r.state:'unknown';n.replaceChildren(el('strong',label),el('span',r?(' · '+r.taskId+' / '+step+' · '+time(r.observedAt)):' · 没有新鲜的受控执行回执'));
 }
 function acceptRunner(res,requestStarted=performance.now()){if(!Number.isFinite(res?.observedAt)||res.observedAt<runnerServerStamp)return;runnerServerStamp=res.observedAt;runnerActivity=res.runnerActivity??null;runnerRead=performance.now();runnerAge=runnerActivity?res.observedAt-runnerActivity.observedAt+Math.max(0,runnerRead-requestStarted):Infinity;}
 async function refreshRunner(){if(runnerLoading)return;runnerLoading=true;const started=performance.now();try{acceptRunner(await request({action:'ceoRunnerStatus'}),started);}catch{runnerActivity=null;runnerAge=Infinity;}finally{runnerLoading=false;paintRunner();}}
 function paint(){
  const search=$('ceoSearch').value.trim().toLowerCase(),filter=$('ceoFilter').value;
  const list=rows.filter(r=>(!filter||r.status===filter)&&(!search||[r.id,r.project,r.title].some(v=>v.toLowerCase().includes(search)))).sort((a,b)=>allowedPriority.indexOf(a.priority)-allowedPriority.indexOf(b.priority)||a.id.localeCompare(b.id));
  tbody.replaceChildren();if(!list.length){const row=el('tr'),cell=el('td',loaded?'暂无匹配任务':'正在读取…');cell.colSpan=7;row.append(cell);tbody.append(row);}
  for(const r of list){
   const row=el('tr');const fields=[r.id,r.project,r.title,r.priority,r.status,time(r.updated_at)];
   for(const [i,value] of fields.entries()){const cell=el('td');cell.dataset.label=['编号','项目','工作内容','优先级','状态','最后更新'][i];const valueNode=el('span',value);if(i===4){valueNode.className='ceo-state';valueNode.dataset.state=r.status;}if(i===3)valueNode.className='ceo-priority';cell.append(valueNode);row.append(cell);}
   const action=el('td');action.dataset.label='操作';const edit=el('button','详情 / 编辑');edit.type='button';edit.onclick=()=>open(r);action.append(edit);row.append(action);tbody.append(row);
  }paintActivity();paintRunner();
 }
 async function refresh(){
  if(loading)return;loading=true;$('ceoRefresh').disabled=true;
  try{const started=performance.now();const res=await request({action:'ceoWorkbenchList'});if(!Array.isArray(res?.rows))throw Error('unavailable');rows=res.rows;activity=res.activity;acceptRunner(res,started);observed=Date.now();loaded=true;paint();$('ceoStatus').textContent='共 '+rows.length+' 项 · 已更新 '+time(res.observedAt);}
  catch{$('ceoStatus').textContent='工作台读取失败，保留上次数据；请刷新。';runnerActivity=null;runnerAge=Infinity;paintActivity();paintRunner();}
  finally{loading=false;$('ceoRefresh').disabled=false;}
 }
 async function open(row){
  if(savePending)return;editing=row;$('ceoEditHeading').textContent=row?'编辑 '+row.id:'新建工作';
  $('ceoId').value=row?.id??'';$('ceoId').readOnly=!!row;
  $('ceoProject').value=row?.project??'';$('ceoTitle').value=row?.title??'';$('ceoPriority').value=row?.priority??'未排序';$('ceoState').value=row?.status??'待开发';$('ceoEvidence').value=row?.evidence??'';
  $('ceoEditStatus').textContent='';$('ceoHistory').hidden=!row;$('ceoHistory').open=false;$('ceoHistoryRows').replaceChildren();dialog.showModal();
  if(row)try{const data=await request({action:'ceoWorkbenchHistory',id:row.id});if(editing?.id!==row.id||!dialog.open)return;
   for(const e of data.events??[]){$('ceoHistoryRows').append(el('p','v'+e.revision+' · '+time(e.at)+' · '+e.snapshot.status+' / '+e.snapshot.priority),el('pre',e.snapshot.evidence??''));}
  }catch{if(dialog.open)$('ceoHistoryRows').textContent='历史版本读取失败';}
 }
 form.onsubmit=async e=>{e.preventDefault();if(savePending)return;savePending=true;$('ceoSave').disabled=true;
  const id=$('ceoId').value.trim(),patch={project:$('ceoProject').value.trim(),title:$('ceoTitle').value.trim(),priority:$('ceoPriority').value,status:$('ceoState').value,evidence:$('ceoEvidence').value.trim().replace(/[\r\n]+/g,' ')};
  try{await request(editing?{action:'ceoWorkbenchUpdate',id,expectedRevision:editing.revision,patch}:{action:'ceoWorkbenchAdd',row:{id,...patch}});dialog.close();await refresh();}
  catch{$('ceoEditStatus').textContent='保存未获确认；原数据仍保留。关闭并刷新后核对，避免重复保存。';}
  finally{savePending=false;$('ceoSave').disabled=false;}
 };
 $('closeCeoEdit').onclick=()=>dialog.close();$('ceoAdd').onclick=()=>open(null);$('ceoRefresh').onclick=refresh;$('ceoSearch').oninput=paint;$('ceoFilter').onchange=paint;
 $('ceoExport').onclick=()=>{if(!loaded)return;const esc=x=>String(x).replaceAll('|','\\|').replace(/[\r\n]+/g,' ');const md=['# CEO 助理工作台','| 编号 | 项目 | 工作内容 | 优先级 | 状态 | 最后更新 | 验收记录 |','|---|---|---|---|---|---|---|',...rows.map(r=>'| '+[r.id,r.project,r.title,r.priority,r.status,time(r.updated_at),r.evidence].map(esc).join(' | ')+' |')].join('\n');const url=URL.createObjectURL(new Blob([md],{type:'text/markdown;charset=utf-8'}));const a=el('a');a.href=url;a.download='CEO-WORKBENCH.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 setInterval(()=>{if(visible()&&!dialog.open)void refresh();},30000);
 setInterval(()=>{if(visible())void refreshRunner();},4000);
 setInterval(()=>{if(visible())paintRunner();},1000);
 return {refresh};
}

// Owner-only office projection. No employee registration, dispatch or capability writes.
const RUNNER_TTL=15000,REPORT_TTL=300000,REPORT_REFRESH_MS=12000;
const steps={test:'测试',build:'构建',git:'Git',diagnose:'诊断',publish:'发布',receipt:'回执核对',inspect:'检查'};
const reportLabels={working:'最近报告：工作中',waiting:'最近报告：等待回执',idle:'最近报告：空闲',paused:'最近报告：暂停'};
export const UNKNOWN_ASSISTANT=Object.freeze({state:'unknown',sceneState:'unknown',label:'状态未知',source:'none',taskId:null,step:null,at:null,note:'暂无可信的近期状态；角色回工位保持待命'});
const fresh=(stamp,at,elapsed,ttl)=>Number.isSafeInteger(stamp)&&Number.isSafeInteger(at)&&at>0&&stamp>=at&&Number.isFinite(elapsed)&&elapsed>=0&&stamp-at+elapsed<ttl;
export function officeAssistantStatus(response,elapsed=0){
 const stamp=response?.observedAt,r=response?.runnerActivity;
 if(fresh(stamp,r?.observedAt,elapsed,RUNNER_TTL)){
  const labels={working:'正在执行',waiting:'等待回执',queued:'后台排队',step_succeeded:'最近步骤通过',step_failed:'最近步骤失败'};
  if(labels[r.state])return {state:r.state,sceneState:r.state,label:labels[r.state],source:'runner',taskId:r.taskId??null,step:steps[r.step]??null,at:r.observedAt,note:'受控执行回执'};
 }
 const a=response?.reportedActivity;
 if(fresh(stamp,a?.at,elapsed,REPORT_TTL)&&reportLabels[a.state])return {state:a.state==='idle'||a.state==='paused'?a.state:'reported',sceneState:a.state,label:reportLabels[a.state],source:'report',taskId:a.task_id??null,step:null,at:a.at,note:typeof a.note==='string'?a.note.slice(0,500):''};
 return UNKNOWN_ASSISTANT;
}
export const DEFAULT_ASSISTANT_NAME='CEO 助理';
export function officeAssistantName(identity,elapsed=0){
 const name=identity?.displayName,age=identity?.ageMs;
 return typeof name==='string'&&name.length>0&&name.trim()===name&&[...name].length<=64&&!/[\p{Cc}\p{Cf}\uFFF9-\uFFFB]/u.test(name)&&Number.isSafeInteger(age)&&age>=0&&Number.isFinite(elapsed)&&elapsed>=0&&age+elapsed<15000?name:DEFAULT_ASSISTANT_NAME;
}
export function officeAssistantTitle(name){return !name||name===DEFAULT_ASSISTANT_NAME?DEFAULT_ASSISTANT_NAME:name+' · '+DEFAULT_ASSISTANT_NAME;}
export function bindOfficeAssistant({request,dialog,onChange=()=>{},onWorkbench=()=>{}}){
 let enabled=false,loading=false,queuedReport=false,generation=0,response=null,report=null,received=0,stamp=0,reportRead=-Infinity,signature='';
 const $=s=>dialog.querySelector(s);
 const current=()=>{const elapsed=Math.max(0,performance.now()-received);return {...officeAssistantStatus(response,elapsed),displayName:officeAssistantName(response?.assistantIdentity,elapsed)};};
 function paint(){
  const v=current();const key=JSON.stringify(v);
  if(key!==signature){signature=key;onChange();}
  if(!dialog.open)return;
  $('#officeAssistantTitle').textContent=officeAssistantTitle(v.displayName);
  const state=$('[data-assistant-state]');state.textContent=v.label;state.dataset.state=v.state;
  $('[data-assistant-task]').textContent=v.taskId?[v.taskId,v.step].filter(Boolean).join(' · '):'—';
  $('[data-assistant-note]').textContent=v.note||'—';
  $('[data-assistant-time]').textContent=v.at?new Date(v.at).toLocaleString(document.documentElement.lang||undefined,{hour12:false}):'—';
 }
 async function refresh(includeReport=false){
  if(!enabled||document.hidden)return;includeReport ||= performance.now()-reportRead>=REPORT_REFRESH_MS;if(loading){queuedReport ||= includeReport;return;}
  loading=true;const g=generation,started=performance.now();
  try{const next=await request({action:includeReport?'ceoWorkbenchList':'ceoRunnerStatus'});if(g===generation){if(!Number.isSafeInteger(next?.observedAt)){response=null;report=null;stamp=0;}else if(next.observedAt>=stamp){if(includeReport){report=next.activity??null;reportRead=performance.now();}stamp=next.observedAt;response={observedAt:stamp,runnerActivity:next.runnerActivity??null,reportedActivity:report,assistantIdentity:next.assistantIdentity??null};received=started;}}}
  catch{if(g===generation){response=null;report=null;stamp=0;}}
  finally{loading=false;paint();if(enabled&&(queuedReport||g!==generation)){const takeReport=queuedReport||g!==generation;queuedReport=false;void refresh(takeReport);}}
 }
 const close=()=>{if(dialog.open)dialog.close();};
 $('[data-assistant-workbench]').onclick=()=>{close();onWorkbench();};
 const timer=setInterval(()=>{if(enabled&&!document.hidden){void refresh();paint();}},4000);
 const onVisibility=()=>{if(!document.hidden&&enabled)void refresh(true);};document.addEventListener('visibilitychange',onVisibility);
 return {snapshot:current,open(){if(!enabled)return;const directory=document.getElementById('officeDirectoryDialog');if(directory?.open)directory.close();if(!dialog.open)dialog.showModal();paint();void refresh(true);},close,
 setActive(next){next=Boolean(next);if(next===enabled)return;enabled=next;generation++;response=null;report=null;queuedReport=false;stamp=0;received=0;reportRead=-Infinity;paint();if(next)void refresh(true);else close();},
 dispose(){enabled=false;clearInterval(timer);document.removeEventListener('visibilitychange',onVisibility);close();}};
}
