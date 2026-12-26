import {officeAssistantTitle} from './team-ceo-workbench-ui.js';
import {assistantOfficeSpots2D,createAssistantWander} from './team-office-leisure.js';
import {bindOfficeWeather} from './team-office-weather-ui.js';
import {officeState} from './team-office-state.js';
import {officeDestinations,officeLayout,renderOfficeScene} from './team-office-scene.js';
import {createOfficeMotion} from './team-office-motion.js';
import {createOfficeIdleDirector} from './team-office-idle-director.js';

const size=12;
export function bindOfficeMode({root,getState,openMember,onStereo,onHealth,getHealth=()=>[],musicPlaying=()=>false,assistant=null}){
 let weather;try{weather=bindOfficeWeather({root});}catch{weather=null;}
 const notice=root.querySelector('#officeRenderNotice');let fallback=false;
 const stage=root.querySelector('.office-stage'),zoom=root.querySelector('#officeZoom');
 const dockDialogs=[['#officeSummaryButton','#officeSummaryDialog'],['#officeDirectoryButton','#officeDirectoryDialog']].map(([trigger,target])=>{
  const button=root.querySelector(trigger),dialog=root.querySelector(target);
  button.onclick=()=>{if(enabled&&!dialog.open)dialog.showModal();};
  return dialog;
 });
 let three=null,threeAttempted=false;
 const canvas=root.querySelector('canvas'),live=root.querySelector('[data-office-summary]'),access=root.querySelector('[data-office-directory]');
 const nav=root.querySelector('[data-office-page]'),prev=nav.querySelector('[data-office-prev]'),next=nav.querySelector('[data-office-next]'),pageText=nav.querySelector('[data-office-position]');
 let enabled=false,state=null,signature='',project='',page=0,hits=[],job=0,animation=0,layoutKey='';
 const motion=createOfficeMotion(),idleDirector=createOfficeIdleDirector(),frogWalk=createAssistantWander({speed:28,clearance:22});
 function restoreRaster(){
  try{three?.dispose();}catch{}three=null;fallback=true;canvas.hidden=false;zoom.hidden=true;queue();
 }
 zoom.querySelector('[data-office-center]').onclick=()=>three?.resetView();
 async function bringUpThree(){
  if(threeAttempted||!enabled)return;
  threeAttempted=true;
  try{
   const m=await import('./team-office-three-runtime.js');
   if(!enabled){threeAttempted=false;return;}
   three=m.createThreeOffice({stage,onMember:openMember,onStereo,onHealth,onAssistant:()=>assistant?.open(),onFallback:restoreRaster,onRedraw:queue});queue();
  }catch{restoreRaster();}
 }
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 function queue(){
  if(!enabled||job)return;
  job=requestAnimationFrame(()=>{job=0;draw();});
 }
 function draw(){
  clearTimeout(animation);animation=0;
  if(!enabled||!state||root.hidden||document.hidden)return;
  if(!stage.clientWidth||!stage.clientHeight){notice.textContent='正在等待场景显示区域。';notice.hidden=false;return;}
  const theme=document.body.dataset.theme;let weatherAnimating=false;
  try{weatherAnimating=weather?.frame({theme,now:performance.now(),fixed:Boolean(reduced?.matches)})??false;}catch{try{weather?.dispose();}catch{}weather=null;}
  const rain=weather?.visual()??null;
  const staff=state.staff.slice(page*size,(page+1)*size),visible=new Set(staff.map(m=>m.id));
  const pairs=state.pairs.filter(p=>visible.has(p.from.id)||visible.has(p.to.id)).slice(0,6);
  if(three){
   try{
    const frame=three.render({staff,pairs,projectKey:project,theme,now:performance.now(),fixed:Boolean(reduced?.matches),music:musicPlaying(),rain,health:getHealth(),assistant:assistant?.snapshot()});
    if(frame){canvas.hidden=true;zoom.hidden=false;notice.hidden=true;if(frame.animated||weatherAnimating)animation=setTimeout(queue,55);return;}
    restoreRaster();
   }catch{restoreRaster();}
  }
  canvas.hidden=false;zoom.hidden=true;
  if(!canvas.clientWidth){notice.textContent='正在等待场景显示区域。';notice.hidden=false;return;}
  const l=officeLayout(canvas.clientWidth,staff.length,pairs.length,{minHeight:canvas.parentElement.clientHeight,extra:assistant?350:100,entertainment:true}),ratio=Math.min(2,Math.max(1,devicePixelRatio||1));
  const pixelsWide=Math.round(l.w*ratio),pixelsHigh=Math.round(l.height*ratio);
  if(canvas.width!==pixelsWide)canvas.width=pixelsWide;
  if(canvas.height!==pixelsHigh)canvas.height=pixelsHigh;
  if(canvas.style.height!==l.height+'px')canvas.style.height=l.height+'px';
  const c=canvas.getContext('2d');if(!c){notice.textContent='当前浏览器无法绘制办公室。仍可用员工索引和任务板。';notice.hidden=false;return;}
  c.setTransform(ratio,0,0,ratio,0,0);c.imageSmoothingEnabled=false;
  const key=JSON.stringify([project,page,l.w]),now=performance.now(),fixed=Boolean(reduced?.matches);
  const poses=motion.sample(officeDestinations(l,staff,pairs,{now,animateIdle:!fixed,idleDirector}),now,{snap:fixed||layoutKey!==key});
  layoutKey=key;
  const assistantState=assistant?.snapshot(),assistantPose=assistantState?frogWalk.sample({state:assistantState.sceneState??assistantState.state,now,spots:assistantOfficeSpots2D(l),fixed}):null;
  hits=renderOfficeScene(c,l,staff,pairs,{poses,step:fixed?0:Math.floor(now/140),theme:document.body.dataset.theme,rain,health:getHealth(),now,fixed,assistant:assistantState?{...assistantState,state:assistantState.sceneState??assistantState.state}:null,assistantPose});
  canvas.dataset.officeLitDeskScreens=String(poses.filter(p=>!p.walking&&p.kind==='desk').length);canvas.dataset.officeMovieGuests=String(poses.filter(p=>!p.walking&&p.activity==='movie').length);canvas.dataset.officeGameGuests=String(poses.filter(p=>!p.walking&&p.activity==='game').length);canvas.dataset.officeTypingActors=String(poses.filter(p=>!p.walking&&p.kind==='desk'&&p.member.state==='working'&&!p.member.inConversation).length);stage.dataset.officeRenderer='two';notice.hidden=!fallback;if(fallback)notice.textContent='3D 暂不可用，已切换为 2D。';
  if(assistant){canvas.dataset.officeAssistantState=assistantState.state;canvas.dataset.officeAssistantName=assistantState.displayName;canvas.dataset.officeAssistantBehavior=assistantPose.behavior;canvas.dataset.officeAssistantScreen=String(assistantPose.atHome&&!assistantPose.moving);canvas.dataset.officeAssistantTyping=String(assistantPose.behavior==='work'&&assistantPose.atHome&&!assistantPose.moving);canvas.dataset.officeAssistantLocation=[assistantPose.x,assistantPose.z].map(v=>v.toFixed(2)).join(',');const hit=hits.find(h=>h.assistant&&!h.assistantDesk),desk=hits.find(h=>h.assistantDesk);if(hit)canvas.dataset.officeAssistantPoint=[(hit.x+hit.w/2)/l.w,(hit.y+20)/l.height].map(x=>x.toFixed(4)).join(',');if(desk)canvas.dataset.officeAssistantDeskPoint=[(desk.x+desk.w/2)/l.w,(desk.y+desk.h/2)/l.height].map(x=>x.toFixed(4)).join(',');}
  if(weatherAnimating)animation=setTimeout(queue,65);
  else if(!fixed){
   if(poses.some(p=>p.walking))queue();
   else if(pairs.length||staff.some(m=>m.state==='working')||assistantState&&(assistantPose?.moving||['working','waiting','queued','idle'].includes(assistantState.sceneState??assistantState.state)))animation=setTimeout(queue,140);
   else if(staff.some(m=>m.state==='idle')||getHealth().some(r=>['success','danger'].includes(r.tone)))animation=setTimeout(queue,180);
  }
 }
 function controls(){
  if(!state)return;
  const pages=Math.max(1,Math.ceil(state.staff.length/size));page=Math.min(page,pages-1);
  nav.hidden=pages===1;prev.disabled=page===0;next.disabled=page+1>=pages;
  pageText.textContent=(page+1)+' / '+pages;
  const work=state.staff.filter(s=>s.state==='working').length;
  live.textContent=state.staff.length+' 人 · '+work+' 人工作中 · '+state.pairs.length+' 组内部沟通'+
   (!state.pairs.length&&!state.hasMessageTransport?' · 员工通信投递未接通':'');
  const buttons=state.staff.map(m=>{
   const b=document.createElement('button');b.type='button';b.textContent=m.name+' · '+(m.inConversation?'沟通中':m.label);
   b.setAttribute('aria-label',b.textContent+(m.title?' · '+m.title:'')+'，打开私聊');
   b.addEventListener('click',()=>openMember(m.id));return b;
  });
  if(assistant){const b=document.createElement('button');b.type='button';b.textContent=officeAssistantTitle(assistant.snapshot()?.displayName);b.setAttribute('aria-label',b.textContent+'，查看状态');b.addEventListener('click',()=>assistant.open());buttons.unshift(b);}
  if(!state.staff.length){const empty=document.createElement('p');empty.textContent='项目暂无员工。';access.replaceChildren(...buttons,empty);}
  else access.replaceChildren(...buttons);
 }
 function normalize(){
  const value=getState();
  if(!value?.projectKey||!value.board){state=null;signature='';return;}
  if(value.projectKey!==project){project=value.projectKey;page=0;signature='';frogWalk.reset();}
  const data=officeState(value.board,project);
  const receipts=value.board.onboarding??[];
  data.staff=data.staff.map(m=>{
   const employee=(value.board.members??[]).find(x=>x.id===m.id);
   const receipt=receipts.find(x=>x.memberId===m.id&&x.generation===employee?.generation);
   const lastTool=(value.board.recentBehavior??[]).find(event=>event.actorKind==='employee'&&event.actorId===m.id&&event.action==='tool.invoke');
   return {...m,onboarded:m.state!=='unbound'&&receipt?.ready!==false,persona:receipt?.persona??null,toolAt:Number(lastTool?.at)||0};
  });
  const key=JSON.stringify([data,assistant?.snapshot()?.displayName]);
  if(key!==signature){signature=key;state=data;controls();}
 }
 function setMode(nextMode){
  enabled=Boolean(nextMode);assistant?.setActive(enabled);
  if(enabled)normalize();
  if(!enabled)for(const dialog of dockDialogs)if(dialog.open)dialog.close();
  root.hidden=!enabled;
  if(enabled){queue();void bringUpThree();}else{clearTimeout(animation);animation=0;layoutKey='';motion.clear();idleDirector.clear();frogWalk.reset();weather?.stop();}
 }
 new MutationObserver(queue).observe(document.body,{attributes:true,attributeFilter:['data-theme']});
 prev.addEventListener('click',()=>{if(page>0){page--;controls();queue();}});
 next.addEventListener('click',()=>{if(state&&(page+1)*size<state.staff.length){page++;controls();queue();}});
 canvas.addEventListener('click',event=>{
  if(!enabled||!state)return;
  const b=canvas.getBoundingClientRect(),x=event.clientX-b.left,y=event.clientY-b.top;
  const cell=hits.find(i=>x>=i.x&&y>=i.y&&x<=i.x+i.w&&y<=i.y+i.h);
  if(cell?.assistant)assistant?.open();else if(cell?.health)onHealth?.();else if(cell)openMember(cell.id);
 });
 canvas.addEventListener('pointermove',event=>{
  if(event.pointerType!=='mouse')return;
  const b=canvas.getBoundingClientRect(),x=event.clientX-b.left,y=event.clientY-b.top;
  canvas.style.cursor=hits.some(i=>x>=i.x&&y>=i.y&&x<=i.x+i.w&&y<=i.y+i.h)?'pointer':'default';
 });
 if(typeof ResizeObserver==='function'){const sizeObserver=new ResizeObserver(queue);sizeObserver.observe(root);sizeObserver.observe(stage);}
 else window.addEventListener('resize',queue);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){layoutKey='';motion.clear();idleDirector.clear();}queue();});
 reduced?.addEventListener?.('change',queue);
 return {setActive(next){if(next!==enabled)setMode(next);else if(next){normalize();queue();}},refresh(){if(enabled){normalize();queue();}},isActive:()=>enabled,reset(){
  state=null;signature='';project='';page=0;hits=[];access.replaceChildren();live.textContent='';setMode(false);
 }};
}

export function officeRunningTasks(board){
 const members=new Map((board?.members??[]).map(m=>[m.id,m.name]));
 return (board?.tasks??[]).filter(t=>t?.state==='running'&&typeof t.title==='string').map(t=>({
  title:t.title,worker:members.get(t.memberId??t.member_id)??'',
 }));
}
export function bindOfficeWorkspace({root,doc=document,onClose}){
 const thread=doc.getElementById('workDirectThread'),drawer=doc.getElementById('officeChatDrawer');
 const mount=doc.getElementById('officeChatMount'),stop=doc.getElementById('officeChatClose');
 const approvals=doc.getElementById('officeApprovalDialog');
 const anchor=doc.createComment('work-chat direct thread');
 thread.before(anchor);
 let active=false;
 stop.onclick=()=>{restore();onClose?.();root.querySelector('canvas')?.focus({preventScroll:true});};
 drawer.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();stop.click();}});
 root.addEventListener('click',e=>{if(active&&!drawer.contains(e.target)){restore();onClose?.();}},true);
 function restore(){
  if(!active)return;
  active=false;drawer.hidden=true;anchor.after(thread);delete doc.body.dataset.officeChat;
 }
 return {isChatOpen:()=>active,closeChat:restore,openChat(){
  if(!active){mount.append(thread);active=true;drawer.hidden=false;doc.body.dataset.officeChat='true';stop.focus({preventScroll:true});}
 },sync(visible){if(!visible){restore();if(approvals.open)approvals.close();}}};
}

// Read-only overlay: the project task records and approvals are still the source of truth.
export function bindOfficeTaskDialog({dialog,getBoard,node,taskStateLabel,goHome}) {
 const title=dialog.querySelector('[data-office-task-title]'),body=dialog.querySelector('[data-office-task-content]');
 const back=dialog.querySelector('[data-office-task-back]');
 const close=()=>{if(dialog.open)dialog.close();};
 function overview(){
  back.hidden=true;title.textContent='项目任务';body.replaceChildren();
  const b=getBoard();if(!b)return close();
  const tasks=[...(b.tasks??[])].sort((a,b)=>Number(b.state==='running')-Number(a.state==='running'));
  for(const t of tasks.slice(0,40)){
   const row=node('button',t.title+' · '+(taskStateLabel(t.state)??t.state));row.type='button';row.dataset.officeTaskRow='';
   row.onclick=()=>{
    const current=getBoard(),item=current?.tasks.find(x=>x.id===t.id);
    if(current!==b||!item){overview();return;}
    back.hidden=false;title.textContent=item.title;body.replaceChildren();
    const worker=current.members.find(m=>m.id===(item.memberId??item.member_id));
    body.append(node('p',[taskStateLabel(item.state)??item.state,worker?.name].filter(Boolean).join(' · ')));
    const details=[item.description,item.acceptance,item.requirements].filter(x=>typeof x==='string'&&x.trim()).slice(0,3);
    for(const d of details){const p=node('p',d);p.dataset.officeTaskDescription='';body.append(p);}
   };
   body.append(row);
  }
  if(!tasks.length)body.append(node('p','项目暂无任务。'));
  if(tasks.length>40)body.append(node('p','另有 '+(tasks.length-40)+' 项任务，可在「任务管理」统一查看。'));
 }
 back.onclick=overview;
 return {open(){overview();if(!dialog.open)dialog.showModal();},close};
}
