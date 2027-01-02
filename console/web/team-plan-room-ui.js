import {renderLeadFinalization,renderLeadRevision} from './team-lead-finalization-ui.js';
import {renderPlanInvitationActions} from './team-plan-invitation-ui.js';
import {renderWorkChatMessageBody} from './team-work-chat-files.js';
import {displayRequestTitle,renderThreadMessage,roomParticipantsForAvatar} from './team-owner-inbox.js';
const labels={accept:'已接受',split:'建议拆分',blocked:'有阻塞',unavailable:'暂无档期'};
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{
 const node=document.createElement(tag);
 if(text!==undefined)node.textContent=text;
 if(cls)node.className=cls;
 return node;
};

export function createPlanRoomView({api,active,getBoard,directEnabled,roleLabel,avatar,onContactsChange}){
 const contacts=$('planRoomContacts'),panel=$('planRoomThread'),directPanel=$('workDirectThread'),
  log=$('planRoomTimeline'),form=$('planRoomForm'),box=$('planRoomDraft'),send=$('planRoomSend'),status=$('planRoomStatus'),invitePanel=$('planRoomInvitations');
 let current=null, timer, cycle=0, signature='', roster='', pending=null, inFlight=false, visible=null;
 const key=r=>r.requestId+':'+r.requestRevision;
 const mode=()=>{panel.hidden=!current&&directEnabled();directPanel.hidden=!!current||!directEnabled();};
 function select(id){
  if(current!==id){current=id;visible=null;signature='';invitePanel?.replaceChildren();box.value='';status.textContent='';pending=null;send.disabled=true;}
  mode();tick();
 }
 async function tick(){
  clearTimeout(timer);
  if(!active())return;
  const seq=++cycle;
  try{
   const rooms=await api('listPlanRooms');
   if(seq!==cycle||!active())return;
   if(!directEnabled()&&!current&&rooms.length)current=key(rooms[0]);
   mode();
   const card=rooms.find(g=>key(g)===current);
   const people=new Map(rooms.map(room=>[key(room),roomParticipantsForAvatar(room,getBoard())]));
   const nextRoster=JSON.stringify([current,rooms,[...people]]);
   if(roster!==nextRoster){
    roster=nextRoster;contacts.replaceChildren();
    if(rooms.length)contacts.append(el('h3','群聊'));
    for(const room of rooms){
     const button=el('button',undefined,'im-contact im-group-contact');
     const title=el('span',displayRequestTitle(room.title));
     const icon=el('span',undefined,'im-group-avatars');icon.setAttribute('aria-hidden','true');
     const roster=people.get(key(room))??[];
     if(avatar&&roster.length){
      for(const m of roster.slice(0,3))icon.append(avatar(m.role));
      if(roster.length>3)icon.append(el('small','+'+(roster.length-3)));
     }else icon.append(el('span','群','im-group-avatar'));
     button.append(icon,title);
     button.title=room.title;
     button.type='button';button.setAttribute('aria-pressed',String(current===key(room)));
     button.onclick=()=>select(key(room));contacts.append(button);
    }
    onContactsChange?.();
   }
   if(!card){
    visible=null;$('planRoomTitle').textContent='分工群';
    $('planRoomMembers').textContent='暂无讨论。Lead 对已确认需求提出分工后，群会出现在这里。';
    form.hidden=true;invitePanel?.replaceChildren();log.replaceChildren();signature='';return;
   }
   const room=await api('readPlanRoom',{id:card.requestId,requestRevision:card.requestRevision});
   if(seq!==cycle||!active()||current!==key(card))return;
   visible=room;form.hidden=room.state!=='discussion';
   $('planRoomTitle').textContent=displayRequestTitle(card.title)+' · 第 '+room.version+' 版';
   $('planRoomTitle').title=card.title;
   const memberSummary=$('planRoomMemberSummary');if(memberSummary)memberSummary.textContent='群成员 · '+(room.participants.length+1)+' 人';
   $('planRoomMembers').textContent=['项目负责人',...room.participants.map(m=>m.name+'（'+roleLabel(m.role)+'）')].join('、');
   send.disabled=inFlight||form.hidden;
   const text=JSON.stringify(room);
   if(signature!==text){
    const atBottom=log.scrollHeight-log.scrollTop-log.clientHeight<40;
    const previous=signature;signature=text;log.replaceChildren();
    if(invitePanel){
     const controls={api,refresh:tick,status,active:()=>active()&&current===key(card)&&visible?.version===room.version};
     renderPlanInvitationActions(invitePanel,room,controls);
     renderLeadRevision(invitePanel,room,controls);
     renderLeadFinalization(invitePanel,room,controls);
    }
    const b=getBoard();
    const names=new Map((b?.members??[]).map(m=>[m.id,m.name]));
    const records=room.messages.map(m=>({...m,kind:'chat'}));
    records.sort((a,b)=>a.at-b.at);
    const feedback=room.feedback.length?el('details',undefined,'plan-feedback-history im-system-card'):null;
    if(feedback){
     const details=feedback;
     details.append(el('summary','分工反馈 · '+room.feedback.length+' 项'));
     const list=el('ul');
     for(const f of room.feedback)list.append(el('li',(names.get(f.memberId)??'历史成员')+' · '+(f.title??f.nodeId)+'：'+(labels[f.decision]??f.decision)));
     details.append(list);
    }
    for(const r of records){
     const who=r.sender?.name??names.get(r.memberId)??'历史成员',role=r.sender?.role;
     renderThreadMessage(log,{
      who:who+(role&&role!=='owner'?' · '+roleLabel(role):''),body:r.body,kind:role==='owner'?'owner':'employee',at:r.at,role
     },{node:el,renderBody:renderWorkChatMessageBody,avatar});

    }
    if(!records.length)log.append(el('p','分工讨论已开始。','im-system-note'));
    if(feedback)log.append(feedback);
    if(invitePanel && (invitePanel.childElementCount??invitePanel.children.length)){
     const tools=el('details',undefined,'im-system-card');
     tools.append(el('summary','查看本群的分工邀请和决定'),invitePanel);log.append(tools);
    }
    if(atBottom||!previous)log.scrollTop=log.scrollHeight;
   }
  }catch(e){
   if(seq===cycle&&active()&&current){visible=null;status.textContent='暂时无法读取分工群：'+e.message;send.disabled=true;}
  }finally{if(seq===cycle&&active())timer=setTimeout(tick,3000);}
 }
 form.onsubmit=async event=>{
  event.preventDefault();
  const room=visible,body=box.value.trim();
  if(!active()||!current||!room||!body||inFlight||send.disabled)return;
  if(!pending||pending.id!==room.requestId||pending.requestRevision!==room.requestRevision||pending.version!==room.version||pending.body!==body)
   pending={id:room.requestId,requestRevision:room.requestRevision,version:room.version,messageId:crypto.randomUUID(),body};
  const submitted=pending;
  const selection=current;inFlight=true;send.disabled=true;status.textContent='';
  try{await api('postPlanRoom',submitted);
   if(current===selection&&pending===submitted){if(box.value.trim()===body)box.value='';pending=null;}
  }catch(e){if(current===selection&&pending===submitted)status.textContent=e.message==='plan_version_conflict'?
   '计划版本已更新。请先核对新分工，再决定是否发送。':'发送未确认：'+e.message;
  }finally{inFlight=false;tick();}
 };
 return {tick,selected:()=>current!==null,direct:()=>select(null),reset(){
  ++cycle;clearTimeout(timer);current=null;visible=null;pending=null;roster='';signature='';send.disabled=true;mode();
 }};
}
