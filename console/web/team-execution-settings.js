import {confirmTeamAction} from './team-global-dialog.js';
import {projectIdentity} from './team-module-icons.js';
const schedulerLabels={start:'启动自动调度',stop:'停止自动调度',tick:'执行一轮调度'};
export function schedulerSummary(s){
 if(typeof s?.automatic!=='boolean')return '调度状态未提供';
 const round=s.inFlight||s.state==='running'?' · 正在处理一轮':s.state==='failed'?' · 上一轮未完成':'';
 return (s.automatic?'自动调度已开启':'自动调度未开启')+round;
}
export function createExecutionSettings({$,node,api,run,refresh,context}){
 function available(action,b){
  if(!b||document.body.classList.contains('lab-preview')||b.operatorControls?.[action]!==true)return false;
  if(action==='stop')return b.scheduler?.automatic===true;
  return b.scheduler?.automatic===false&&!b.scheduler?.inFlight;
 }
 function render(b){
  const text=schedulerSummary(b.scheduler);
  $('#schedulerState').textContent=text+' →';$('#projectExecutionStatus').textContent=text;
  const details=$('#schedulerControls');
  for(const action of Object.keys(schedulerLabels))$('#'+action).hidden=!available(action,b);
  details.hidden=!Object.keys(schedulerLabels).some(action=>available(action,b));
  if(details.hidden)details.open=false;
  $('#projectExecutionReadOnly').textContent='当前没有可执行的调度操作。';$('#projectExecutionReadOnly').hidden=!details.hidden;
 }
 function global(rows,selectProject){
  const root=$('#runtimeProjects');root.replaceChildren();
  if(!rows.length)root.append(node('p','暂无已授权项目。','muted'));
  for(const p of rows){
   const row=node('article',undefined,'lobby-panel');
   const status=node('p',p.unavailable?'项目状态暂不可用':schedulerSummary(p.scheduler));
   status.dataset.tone=p.unavailable?'warning':p.scheduler?.automatic?'success':'neutral';
   const button=node('button','查看项目调度');button.type='button';button.onclick=()=>selectProject(p.projectKey,'execution');
   const heading=node('h3');heading.append(projectIdentity(p.label??p.projectKey,{linked:p.chatProjectLinked===true}));
   row.append(heading,status,button);root.append(row);
  }
 }
 for(const [action,label] of Object.entries(schedulerLabels))$('#'+action).onclick=async()=>{
  const before=context();
  if(before.view!=='execution'||!before.project||!available(action,before.board))return;
  if(!await confirmTeamAction('只对当前项目执行「'+label+'」？'+(action==='stop'?'':'可能立即派发符合条件的任务。')))return;
  void run(async()=>{
   const now=context();
   if(now.view!=='execution'||now.project!==before.project||!available(action,now.board))throw Error('项目或权限已改变，请刷新');
   await api(action);await refresh();
  });
 };
 return {render,global};
}
