// Owner-only office projection. No employee registration, dispatch or capability writes.
const RUNNER_TTL=15000,REPORT_TTL=300000;
const steps={test:'测试',build:'构建',git:'Git',diagnose:'诊断',publish:'发布',receipt:'回执核对',inspect:'检查'};
const reportLabels={working:'最近报告：工作中',waiting:'最近报告：等待回执',idle:'最近报告：空闲',paused:'最近报告：暂停'};
export const UNKNOWN_ASSISTANT=Object.freeze({state:'unknown',label:'状态未知',source:'none',taskId:null,step:null,at:null,note:'暂无可信的近期状态'});
const fresh=(stamp,at,elapsed,ttl)=>Number.isSafeInteger(stamp)&&Number.isSafeInteger(at)&&at>0&&stamp>=at&&Number.isFinite(elapsed)&&elapsed>=0&&stamp-at+elapsed<ttl;
export function officeAssistantStatus(response,elapsed=0){
 const stamp=response?.observedAt,r=response?.runnerActivity;
 if(fresh(stamp,r?.observedAt,elapsed,RUNNER_TTL)){
  const labels={working:'正在执行',waiting:'等待回执',queued:'后台排队',step_succeeded:'最近步骤通过',step_failed:'最近步骤失败'};
  if(labels[r.state])return {state:r.state,label:labels[r.state],source:'runner',taskId:r.taskId??null,step:steps[r.step]??null,at:r.observedAt,note:'受控执行回执'};
 }
 const a=response?.reportedActivity;
 if(fresh(stamp,a?.at,elapsed,REPORT_TTL)&&reportLabels[a.state])return {state:a.state==='idle'||a.state==='paused'?a.state:'reported',label:reportLabels[a.state],source:'report',taskId:a.task_id??null,step:null,at:a.at,note:typeof a.note==='string'?a.note.slice(0,500):''};
 return UNKNOWN_ASSISTANT;
}
export function bindOfficeAssistant({request,dialog,onChange=()=>{},onWorkbench=()=>{}}){
 let enabled=false,loading=false,generation=0,response=null,received=0,stamp=0,signature='';
 const $=s=>dialog.querySelector(s);
 const current=()=>officeAssistantStatus(response,Math.max(0,performance.now()-received));
 function paint(){
  const v=current();const key=JSON.stringify(v);
  if(key!==signature){signature=key;onChange();}
  if(!dialog.open)return;
  const state=$('[data-assistant-state]');state.textContent=v.label;state.dataset.state=v.state;
  $('[data-assistant-task]').textContent=v.taskId?[v.taskId,v.step].filter(Boolean).join(' · '):'—';
  $('[data-assistant-note]').textContent=v.note||'—';
  $('[data-assistant-time]').textContent=v.at?new Date(v.at).toLocaleString(document.documentElement.lang||undefined,{hour12:false}):'—';
 }
 async function refresh(){
  if(!enabled||document.hidden||loading)return;
  loading=true;const g=generation,started=performance.now();
  try{const next=await request({action:'ceoRunnerStatus'});if(g===generation){if(!Number.isSafeInteger(next?.observedAt)){response=null;stamp=0;}else if(next.observedAt>=stamp){stamp=next.observedAt;response=next;received=started;}}}
  catch{if(g===generation){response=null;stamp=0;}}
  finally{loading=false;paint();if(g!==generation&&enabled)void refresh();}
 }
 const close=()=>{if(dialog.open)dialog.close();};
 $('[data-assistant-workbench]').onclick=()=>{close();onWorkbench();};
 const timer=setInterval(()=>{if(enabled&&!document.hidden){void refresh();paint();}},4000);
 const onVisibility=()=>{if(!document.hidden&&enabled)void refresh();};document.addEventListener('visibilitychange',onVisibility);
 return {snapshot:current,open(){if(!enabled)return;const directory=document.getElementById('officeDirectoryDialog');if(directory?.open)directory.close();if(!dialog.open)dialog.showModal();paint();void refresh();},close,
 setActive(next){next=Boolean(next);if(next===enabled)return;enabled=next;generation++;response=null;stamp=0;received=0;paint();if(next)void refresh();else close();},
 dispose(){enabled=false;clearInterval(timer);document.removeEventListener('visibilitychange',onVisibility);close();}};
}
