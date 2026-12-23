// App-wide dialog chrome and asynchronous confirmation.
const selector='dialog';
const closePattern=/^(?:关闭(?:弹窗)?|取消)$/u;
let initialized=false,confirmation=null,pending=null,scrollLock=null,touchY=null,modalStack=[];
function appClose(d){
 if(!d?.open)return;
 if(typeof d.requestClose==='function'){d.requestClose();return;}
 const event=new Event('cancel',{cancelable:true});
 if(d.dispatchEvent(event))d.close();
}
function own(d,e){return !!e&&e.closest(selector)===d;}
function outside(d,e){
 const r=d.getBoundingClientRect();
 return e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom;
}
function chrome(d){
 if(d.dataset.teamDialog)return;
 d.dataset.teamDialog='true';
 const candidates=[...d.querySelectorAll('button')].filter(e=>own(d,e));
 let close=candidates.find(e=>e.hasAttribute('data-team-dialog-close')||/^close[A-Z]/.test(e.id)||closePattern.test(e.textContent.trim()));
 if(!close){
  close=document.createElement('button');close.type='button';close.textContent='关闭';close.onclick=()=>appClose(d);d.prepend(close);
 }
 close.dataset.teamDialogClose='true';
 if(!close.getAttribute('aria-label'))close.setAttribute('aria-label','关闭弹窗');
 close.title='关闭';
 const stickClose=()=>d.style.setProperty('--team-dialog-scroll-top',Math.max(0,d.scrollTop)+'px');
 d.addEventListener('scroll',stickClose,{passive:true});stickClose();
}
function openDialogs(){return [...document.querySelectorAll('dialog[open]')].filter(d=>d.isConnected);}
function synchronizeModalViewport(){
 const root=document.documentElement,v=window.visualViewport;
 if(!modalStack.length||!v||v.scale!==1||!Number.isFinite(v.height)||v.height<=0){
  for(const name of ['--team-modal-visible-height','--team-modal-visible-top','--team-modal-visible-bottom','--team-modal-top-clearance'])root.style.removeProperty(name);
  return;
 }
 root.style.setProperty('--team-modal-visible-height',Math.floor(v.height)+'px');
 root.style.setProperty('--team-modal-visible-top',Math.max(0,Math.round(v.offsetTop||0))+'px');
 root.style.setProperty('--team-modal-visible-bottom',Math.max(0,Math.round(window.innerHeight-v.height-(v.offsetTop||0)))+'px');
 const keyboard=window.matchMedia('(max-width:700px)').matches&&document.activeElement?.matches('input:not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]')&&v.height<screen.height*.76;
 root.style.setProperty('--team-modal-top-clearance',keyboard?'64px':'12px');
}
function synchronizeModalLock(){
 const open=openDialogs();modalStack=modalStack.filter(d=>open.includes(d));for(const d of open)if(!modalStack.includes(d))modalStack.push(d);
 if(open.length&&!scrollLock){
  scrollLock={x:window.scrollX,y:window.scrollY};
  document.documentElement.style.setProperty('--team-modal-scroll-y',String(-scrollLock.y)+'px');
  document.documentElement.classList.add('team-modal-open');
 }else if(!open.length&&scrollLock){
  const saved=scrollLock;scrollLock=null;touchY=null;document.documentElement.classList.remove('team-modal-open');document.documentElement.style.removeProperty('--team-modal-scroll-y');window.scrollTo(saved.x,saved.y);
 }
 synchronizeModalViewport();
}
function scrollWithinDialog(event,delta){
 const d=modalStack.at(-1);if(!d||!d.open||!delta)return;
 let node=event.target instanceof Element?event.target:null;
 if(!node||!(node===d||d.contains(node))){if(event.cancelable)event.preventDefault();return;}
 while(node){
  const style=getComputedStyle(node),scrollable=/(auto|scroll)/.test(style.overflowY)&&node.scrollHeight-node.clientHeight>1;
  if(scrollable&&((delta<0&&node.scrollTop>0)||(delta>0&&node.scrollTop+node.clientHeight<node.scrollHeight-1)))return;
  if(node===d)break;node=node.parentElement;
 }
 if(event.cancelable)event.preventDefault();
}
export function installTeamDialogs(){
 if(initialized)return;initialized=true;
 document.querySelectorAll(selector).forEach(chrome);
 new MutationObserver(entries=>{
  for(const entry of entries)for(const n of entry.addedNodes){
   if(n.nodeType!==1)continue;
   if(n.matches(selector))chrome(n);
   n.querySelectorAll(selector).forEach(chrome);
  }
  synchronizeModalLock();
 }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
 document.addEventListener('close',synchronizeModalLock,true);
 window.visualViewport?.addEventListener('resize',synchronizeModalViewport);window.visualViewport?.addEventListener('scroll',synchronizeModalViewport);window.addEventListener('resize',synchronizeModalViewport);
 document.addEventListener('wheel',e=>{if(modalStack.length)scrollWithinDialog(e,e.deltaY);},{capture:true,passive:false});
 document.addEventListener('touchstart',e=>{touchY=e.touches.length===1?e.touches[0].clientY:null;},{capture:true,passive:true});
 document.addEventListener('touchmove',e=>{if(touchY===null||e.touches.length!==1)return;const y=e.touches[0].clientY,delta=touchY-y;touchY=y;if(modalStack.length)scrollWithinDialog(e,delta);},{capture:true,passive:false});
 document.addEventListener('touchend',()=>{touchY=null;},{capture:true,passive:true});
 synchronizeModalLock();
 let press=null;
 document.addEventListener('pointerdown',e=>{
  const d=e.target;
  press=d instanceof HTMLDialogElement&&d.open&&outside(d,e)?d:null;
 },true);
 document.addEventListener('click',e=>{
  const d=press;press=null;
  if(d&&e.target===d&&d.open&&outside(d,e)){e.preventDefault();appClose(d);}
 },true);
}
function confirmElements(){
 if(confirmation)return confirmation;
 installTeamDialogs();
 const d=document.createElement('dialog');d.id='teamGlobalConfirmation';d.className='team-confirm-modal';d.setAttribute('aria-labelledby','teamGlobalConfirmTitle');d.setAttribute('aria-describedby','teamGlobalConfirmDetail');
 const title=document.createElement('h2'),text=document.createElement('p'),actions=document.createElement('div');
 const cancel=document.createElement('button'),apply=document.createElement('button'),close=document.createElement('button');
 title.id='teamGlobalConfirmTitle';text.id='teamGlobalConfirmDetail';actions.className='team-confirm-actions';
 close.type=cancel.type=apply.type='button';close.dataset.teamDialogClose='true';close.textContent='关闭';cancel.textContent='取消';cancel.autofocus=true;
 apply.dataset.teamConfirmApply='true';cancel.dataset.teamConfirmCancel='true';
 function settle(p,decision){
  if(!p||pending!==p)return;
  pending=null;
  const ok=decision&&p.scope===scope();
  if(p.trigger?.isConnected&&!p.trigger.disabled)p.trigger.focus({preventScroll:true});
  p.resolve(ok);
 }
 d.addEventListener('cancel',e=>{e.preventDefault();const p=pending;d.close('cancelled');settle(p,false);});
 close.onclick=cancel.onclick=()=>appClose(d);
 apply.onclick=()=>{
  if(!pending||pending.scope!==scope())return appClose(d);
  const p=pending;d.close('approved');settle(p,true);
 };
 actions.append(cancel,apply);d.append(close,title,text,actions);document.body.append(d);chrome(d);
 d.addEventListener('close',()=>{if(!d.open)settle(pending,false);});
 const abort=()=>{if(d.open&&pending?.scope!==scope())appClose(d);};
 window.addEventListener('hashchange',abort);
 document.addEventListener('change',e=>{if(e.target?.id==='project')abort();});
 confirmation={d,title,text,cancel,apply,close};
 return confirmation;
}
function scope(){return JSON.stringify([location.hash,document.getElementById('project')?.value??'']);}
export function confirmTeamAction(message,{title='确认操作',approveLabel='确认'}={}){
 const view=confirmElements();
 if(pending||view.d.open)return Promise.resolve(false);
 view.title.textContent=title;view.text.textContent=message;view.apply.textContent=approveLabel;
 for(const b of [view.close,view.cancel,view.apply])b.disabled=false;
 view.d.returnValue='';
 return new Promise(resolve=>{
  pending={resolve,scope:scope(),trigger:document.activeElement};
  try{view.d.showModal();view.cancel.focus({preventScroll:true});}
  catch{pending=null;resolve(false);}
 });
}
