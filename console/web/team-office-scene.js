import {paintOfficeAssistant,paintOfficeAssistantDesk,paintOfficeAssistantRoom,paintEntertainmentScreen} from './team-office-decor.js';
import {keyboardTap} from './team-office-voxel-kit.js';
import {paintOfficeHealthBoard} from './team-office-health.js';
import {idleOfficePose} from './team-office-idle.js';
const officeTheme=new WeakMap(),daylight={"#18263d":"#e8eee6","#223653":"#e1e8dd","#243954":"#dbe5db","#1a2c46":"#cbd8cc","#273149":"#d2dfdc","#5b6c87":"#95aaa7","#111d33":"#9eb5ba","#365779":"#b6d4df","#5589a2":"#cde6ee","#192a45":"#b7cbc6","#2a405f":"#f5f7ef","#426181":"#bfd4c8","#203451":"#d0dfd6","#3c5471":"#afbfc0","#233753":"#b6c9bf","#2d4664":"#f2f4ee","#243854":"#e0e9df","#e8f0ff":"#193328","#c9d7ef":"#344c46","#bfcee2":"#4a6258","#becee3":"#3f564d","#a4f5cd":"#1d624b","#bdcee3":"#324f43"};
const tone=(c,ink)=>officeTheme.get(c)==='light'?(daylight[ink]??ink):ink;
const palette={lead:'#a58aff',developer:'#68a9f7',qa:'#69d8af',devops:'#f5a96f',designer:'#f49bd2',reviewer:'#69d6e7',writer:'#a3afc3'};
const color=r=>palette[r]??'#a3afc3';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function paint(c,x,y,w,h,ink){c.fillStyle=tone(c,ink);c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));}
function text(c,label,x,y,{size=12,ink='#e8f0ff',width=Infinity,weight=500,align='left'}={}){
 c.font=weight+' '+size+'px system-ui, sans-serif';c.fillStyle=tone(c,ink);c.textAlign=align;c.textBaseline='top';
 let value=String(label??'');
 if(Number.isFinite(width)&&c.measureText(value).width>width){
  const chars=Array.from(value);while(chars.length&&c.measureText(chars.join('')+'…').width>width)chars.pop();
  value=chars.join('')+'…';
 }
 c.fillText(value,Math.round(x),Math.round(y));
}
function person(c,x,y,m,{face=0,dim=false,work=false,talk=false,walk=false,mood=null,step=0}={}){
 c.save();if(dim)c.globalAlpha=.45;
 const accent=color(m.role);
 if(mood==='charge'&&!walk)paint(c,x+12,y+8,3,5+(step%5),'#9af4a5');
 paint(c,x-12,y+27,24,5,'#101b30');       // floor shadow
 if(work)y+=4;
 if(!walk&&mood==='play')y-=step%4===1?3:0;
 const stride=walk?(step%2?3:-3):0;
 if(walk)y-=step%2;
 paint(c,x-7,y+20,14,6,'#10213b');        // legs and pads
 paint(c,x-9-stride,y+24,6,4,'#7b92aa');paint(c,x+3+stride,y+24,6,4,'#7b92aa');
 paint(c,x-8,y+12,16,10,'#182439');
 paint(c,x-6,y+13,12,7,accent);
 paint(c,x-11,y+14+(walk?stride:0),3,6,'#c3d6f2');
 if(work){
  // Both articulated arms reach the adjacent visible keyboard.
  for(const [i,yy] of [13,19].entries()){
   const tap=Math.round(keyboardTap(step*140,i)*2);
   paint(c,x+7,y+yy,13,3,'#a5b7c8');paint(c,x+20,y+yy-1,6,4,'#cedcf4');
   paint(c,x+25,y+yy+tap-1,4,2,'#e8eff9');paint(c,x+25,y+yy+tap+2,4,2,'#e8eff9');
  }
 }else if(mood==='play'&&!walk){
  paint(c,x+8,y+9+(step%3),5,4,'#e3f5fe');paint(c,x+12,y+2-(step%4)*2,5,5,'#ffc872');
 }else if(mood==='stretch'&&!walk){
  const lift=step%6<3?7:2;
  paint(c,x-13,y+12-lift,4,7,'#c3d6f2');paint(c,x+9,y+12-lift,4,7,'#e3f5fe');
 }else if(talk){
  const gesture=step%2?2:5;
  paint(c,face>0?x+8:x-13,y+11+gesture,5,5,'#e3f5fe');
 }else paint(c,x+8,y+14-(walk?stride:0),3,6,'#c3d6f2');
 paint(c,x-10,y-3,20,15,'#101b30');
 paint(c,x-8,y-5,16,2,'#cedcf4');paint(c,x-8,y-3,16,12,'#a8c2ed');
 if(face){
  // Profile view reads as facing the other robot or its workstation.
  paint(c,x-3+face*2,y-1,10,7,'#1d3455');paint(c,x+face*6,y+1,2,2,'#ebf6ff');
  paint(c,x+face*9+(face<0?-2:0),y+2,3,4,'#cedcf4');
  if(talk)paint(c,x+face*6,y+4,2,step%2?2:1,'#87e5ee');
 }else{
  paint(c,x-6,y-1,12,7,'#1d3455');
  const eye=mood==='rest'||mood==='look'&&step%12===0?1:2;
  paint(c,x-4,y+1,2,eye,'#ebf6ff');paint(c,x+2,y+1,2,eye,'#ebf6ff');
 }
 paint(c,x-2,y-9,3,4,accent);paint(c,x-3,y-11,5,2,accent);
 if(work)paint(c,x+11,y-5,3,3,step%3===2?'#377871':'#75e5b4');
 c.restore();
}
function floor(c,w,h,rain){
 paint(c,0,0,w,h,'#18263d');
 for(let y=42;y<h;y+=18)for(let x=(y%36===6?0:-18);x<w;x+=36){
  paint(c,x,y,36,17,(Math.floor(y/18)+Math.floor(x/36))%2?'#223653':'#243954');
  paint(c,x,y+16,36,1,'#1a2c46');
 }
 paint(c,0,0,w,42,'#273149');paint(c,0,40,w,3,'#5b6c87');
 for(let x=12;x+48<w;x+=67){
  paint(c,x,6,46,22,'#111d33');paint(c,x+3,9,40,16,'#365779');
  paint(c,x+5,10,17,13,'#5589a2');paint(c,x+25,10,16,13,'#5589a2');
  if(rain){
   const sx=Math.min(rain.width-1,Math.floor(x/w*rain.width)),sw=Math.max(1,Math.min(rain.width-sx,Math.round(40/w*rain.width)));
   const sh=Math.min(rain.height,Math.max(14,Math.round(rain.height*.12)));
   paint(c,x+5,10,36,13,'#16263b');c.drawImage(rain,sx,0,sw,sh,x+5,10,36,13);
   paint(c,x+22,10,3,13,'#365779');
  }else paint(c,x+6,11,15,2,'#75aec4');
 }
}
function decor(c,x,y){
 paint(c,x-2,y+21,20,5,'#101e35');paint(c,x,y+13,14,10,'#805d65');
 paint(c,x+5,y+3,4,12,'#66bb8f');paint(c,x+1,y+6,5,5,'#488b75');paint(c,x+9,y+1,5,7,'#78c6a3');
}
function desk(c,x,y,w,m,step,seated=false){
 paint(c,x,y,w,86,'#192a45');paint(c,x+1,y+1,w-2,84,'#2a405f');
 paint(c,x+1,y+1,w-2,1,'#426181');
 const cx=x+w/2,active=m.state==='working'&&!m.inConversation;
 paint(c,cx-28,y+37,16,11,'#203451');paint(c,cx-25,y+39,10,6,'#3c5471');
 paint(c,cx-10,y+39,38,16,'#5c4d63');paint(c,cx-11,y+36,40,6,'#b4928b');paint(c,cx-9,y+53,3,8,'#7e6677');paint(c,cx+25,y+53,3,8,'#7e6677');
 paint(c,cx+1,y+24,21,13,'#101b2f');paint(c,cx+3,y+26,17,8,seated?'#73d0dc':'#10151e');
 if(active&&seated){
  paint(c,cx+5,y+28,7,1,'#e7f5e9');paint(c,cx+5,y+31,5+(step%4)*2,1,'#c4faf3');
  paint(c,cx-5+(step%2)*2,y+39,2,1,'#a8edc2');
 }
 paint(c,cx+8,y+37,7,2,'#15233d');
 paint(c,x+6,y+64,4,9,color(m.role));
 text(c,m.name,x+13,y+61,{size:12,width:w-19,weight:720});
 text(c,m.inConversation?'沟通区':m.label,x+13,y+75,{size:10,ink:active?'#a4f5cd':'#becee3',width:w-19});
}
function meeting(c,x,y,w,p,hits,step,speaker){
 paint(c,x,y,w,92,'#233753');paint(c,x+1,y+1,w-2,89,'#2d4664');
 const table=x+w/2;
 paint(c,table-21,y+42,42,16,'#957587');paint(c,table-23,y+40,46,5,'#c6a5a1');
 paint(c,table-17,y+58,4,7,'#84667a');paint(c,table+13,y+58,4,7,'#84667a');
 if(speaker!==null){
  const bubble=table+speaker*11;
  paint(c,bubble-13,y+14,26,13,'#bce5ee');paint(c,bubble+speaker*7-2,y+26,4,4,'#bce5ee');
  for(let i=0;i<3;i++)paint(c,bubble-7+i*6,y+19,3,3,i<=step%3?'#3a6c85':'#8fb8cb');
 }
 text(c,p.from.name,x+8,y+72,{size:11,weight:700,width:w/2-12});text(c,p.to.name,x+w-8,y+72,{size:11,weight:700,width:w/2-12,align:'right'});
 hits.push({x,y,w:w/2,h:92,id:p.from.id},{x:x+w/2,y,w:w/2,h:92,id:p.to.id});
}
export function officeLayout(width,staffCount,pairCount,{minHeight=0,extra=0,entertainment=false}={}){
 const w=Math.max(160,Math.floor(width)),pad=w<390?10:16,gap=w<390?8:12;
 const columns=w>=770?4:w>=540?3:w<265?1:2,meetCols=w>=620?2:1;
 const height=42+32+Math.max(1,Math.ceil(pairCount/meetCols))*102+31+Math.ceil(staffCount/columns)*96+14;
 const officeHeight=Math.max(height+extra,minHeight);return {w,height:officeHeight+(entertainment?254:0),officeHeight,pad,gap,columns,meetCols,amenities:extra>=100,entertainment};
}
function cells(l,staff,pairs){
 const {w,pad,gap,columns,meetCols}=l;
 const mw=(w-2*pad-gap*(meetCols-1))/meetCols;
 const tw=(w-2*pad-gap*(columns-1))/columns;
 const deskY=73+Math.max(1,Math.ceil(pairs.length/meetCols))*102+30;
 return {
  desks:staff.map((member,i)=>({member,x:pad+i%columns*(tw+gap),y:deskY+Math.floor(i/columns)*96,w:tw})),
  meetings:pairs.map((pair,i)=>({pair,x:pad+i%meetCols*(mw+gap),y:73+Math.floor(i/meetCols)*102,w:mw})),
  deskY
 };
}

export function officeEntertainmentVisitors(l,staff,now,enabled=true){
 const visits=new Map();if(!enabled||!l.entertainment)return visits;
 const idle=staff.filter(m=>m.state==='idle'&&!m.inConversation);
 const t=Math.max(0,Number(now)||0),cycle=Math.floor(t/46000),phase=t%46000;
 if(!idle.length||phase<10500||phase>30500)return visits;
 for(const [i,activity] of ['movie','game'].entries()){
  if(i>=idle.length)break;
  const member=idle[(cycle+i)%idle.length],x=l.pad+(l.w-2*l.pad)*(.25+i*.5),y=l.officeHeight+135;
  visits.set(member.id,{x,y,face:0,mood:activity==='game'?'play':'rest',activity,kind:'idle',seat:'entertainment:'+activity});
 }
 return visits;
}
export function officeDestinations(l,staff,pairs,{now=0,animateIdle=false,idleDirector=null}={}){
 const {desks,meetings}=cells(l,staff,pairs),actors=new Map(),entertainment=officeEntertainmentVisitors(l,staff,now,animateIdle);
 idleDirector?.prune(staff.filter(m=>m.state==='idle'&&!m.inConversation).map(m=>m.id));
 let lastMood=null;
 for(const {member,x,y,w} of desks)if(!member.inConversation){
  if(entertainment.has(member.id)){actors.set(member.id,{member,...entertainment.get(member.id)});continue;}
  const home={x:x+w/2-19,y:y+26};
  const args={...home,width:w,enabled:animateIdle,avoid:lastMood};
  const idle=idleDirector?idleDirector.sample(member,now,args):idleOfficePose(member,now,args);
  if(idle)lastMood=idle.mood;
  const away=idle&&(idle.x!==home.x||idle.y!==home.y);
  actors.set(member.id,{member,...home,seat:'desk:'+member.id,face:1,kind:'desk',...(idle?{...idle,seat:(away?'idle:':'desk:')+member.id,kind:away?'idle':'desk'}:{})});
 }
 for(const {pair,x,y,w} of meetings){
  const offset=clamp(w*.26,39,70);
  for(const [member,side] of [[pair.from,-1],[pair.to,1]]){
   actors.set(member.id,{member,x:x+w/2+side*offset,y:y+32,
    seat:JSON.stringify(['meeting',pair.from.id,pair.to.id]),face:-side,kind:'meeting'});
  }
 }
 return [...actors.values()];
}

export function renderOfficeScene(c,l,staff,pairs,{poses=officeDestinations(l,staff,pairs),step=0,theme='dark',rain=null,health=[],now=0,fixed=false,assistant=null,assistantPose=null}={}){
 const {w,height,pad}=l,hits=[];
 const {desks,meetings,deskY}=cells(l,staff,pairs);
 const actors=new Map(poses.map(p=>[p.member.id,p]));
 const readyToTalk=new Map();
 officeTheme.set(c,theme);
 floor(c,w,height,rain);
 if(l.amenities)paintOfficeLounge(c,w,l.officeHeight??height,pad);
 if(l.entertainment)paintOfficeEntertainment(c,l,poses,now,fixed);
 text(c,'沟通区',pad,50,{size:14,weight:720});
 text(c,pairs.length?pairs.length+' 组正在沟通':'暂无进行中的内部沟通',w-pad,53,{size:11,align:'right',ink:'#c9d7ef'});
 const y=73;
 if(!pairs.length){
  paint(c,pad,y,w-pad*2,82,'#243854');
  const x=w/2;paint(c,x-34,y+28,68,31,'#8d7487');paint(c,x-37,y+24,74,8,'#b6a0ad');
  paint(c,x-29,y+58,5,8,'#b696a7');paint(c,x+24,y+58,5,8,'#b696a7');
  decor(c,pad+12,y+48);decor(c,w-pad-34,y+48);
 }
 meetings.forEach(({pair,x,y,w})=>{
  const a=actors.get(pair.from.id),b=actors.get(pair.to.id);
  const speaker=a&&!a.walking&&b&&!b.walking?(Math.floor(step/5)%2===0?-1:1):null;
  if(speaker!==null)readyToTalk.set(speaker<0?pair.from.id:pair.to.id,true);
  meeting(c,x,y,w,pair,hits,step,speaker);
 });
 text(c,'项目工位',pad,deskY-28,{size:14,weight:720});
 for(const {member,x,y,w} of desks){
  const pose=actors.get(member.id);desk(c,x,y,w,member,step,Boolean(pose&&!pose.walking&&pose.kind==='desk'));hits.push({x,y,w,h:86,id:member.id});
 }
 if(!staff.length)text(c,'项目还没有员工工位',w/2,deskY+1,{align:'center',ink:'#bfcee2',size:12});
 // Walkers render last, and are tappable at their current positions.
 for(const p of poses.slice().sort((a,b)=>Number(!!a.walking)-Number(!!b.walking))){
  person(c,p.x,p.y,p.member,{face:p.face,step:step+(p.poseOffset??0),walk:p.walking,mood:p.walking?null:p.mood,
   talk:!p.walking&&readyToTalk.has(p.member.id),
   work:!p.walking&&p.kind==='desk'&&p.member.state==='working'&&!p.member.inConversation,
   dim:['unbound','unknown','replacement_pending','handoff_pending'].includes(p.member.state)});
  if(p.walking||p.kind==='idle')hits.unshift({x:p.x-13,y:p.y-12,w:26,h:44,id:p.member.id});
 }
 const bx=w-pad-149;paintOfficeHealthBoard(c,bx,72,148,76,health,now,fixed);
 hits.unshift({x:bx,y:72,w:148,h:76,health:true});
 if(assistant){paintOfficeAssistantRoom(c,l,theme,assistant.displayName);hits.unshift(paintOfficeAssistantDesk(c,l,theme,Boolean(assistantPose?.atHome&&!assistantPose?.moving)));hits.unshift(paintOfficeAssistant(c,l,assistant.state,now,fixed,assistantPose,assistant.displayName));}
 return hits;
}

function paintOfficeLounge(c,w,h,pad){
 const y=h-84,span=w-pad*2,mid=w/2;
 paint(c,pad,y,span,65,'#243854');text(c,'休息区',pad+10,y+8,{size:12,weight:700});
 decor(c,pad+12,y+29);decor(c,w-pad-32,y+29);
 paint(c,mid-45,y+26,59,27,'#b59796');paint(c,mid-46,y+30,61,10,'#dbc4ac');
 paint(c,mid-46,y+38,60,14,'#9a7d81');paint(c,mid+28,y+28,29,26,'#bf9b70');
 paint(c,mid+32,y+32,21,17,'#dfc6a8');paint(c,mid+40,y+34,5,6,'#fbedd3');
}

function paintOfficeEntertainment(c,l,poses,now,fixed){
 const y=l.officeHeight+8,span=l.w-2*l.pad,gap=8,half=(span-gap)/2;
 paint(c,l.pad,y,span,178,'#243854');text(c,'娱乐区',l.pad+8,y+6,{size:14,weight:700});
 for(const [i,kind] of ['movie','game'].entries()){
  const x=l.pad+i*(half+gap),mid=x+half/2,sw=Math.min(half-12,104),sh=sw*.56;
  text(c,kind==='movie'?'电影':'游戏',mid,y+26,{size:11,weight:600,align:'center'});
  const sy=y+43;paint(c,mid-sw/2-3,sy-3,sw+6,sh+6,'#101b2f');
  const active=poses.some(p=>p.activity===kind&&!p.walking);
  paintEntertainmentScreen(c,mid-sw/2,sy,sw,sh,kind,active&&!fixed?Math.floor(now/140)%600:0);
  paint(c,mid-23,y+137,46,17,'#8b9c91');paint(c,mid-25,y+150,50,5,'#5c6d67');
  if(kind==='game'){paint(c,mid-8,y+130,16,6,'#263547');paint(c,mid+3,y+131,3,2,'#a2e8c2');}
 }
}
