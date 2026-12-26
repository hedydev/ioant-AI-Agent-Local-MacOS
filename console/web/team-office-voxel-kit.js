import {officePlaced} from './team-office-life.js';
// Adapted geometry recipes from the project owner's BlockUWorld developer room.
// Source attribution and exact revision are in docs/ai-team-office-3d.md.
const b=(w,h,d,x,y,z,color,glow=false)=>({size:[w,h,d],at:[x,y,z],color,glow});
const sides=[-1,1],wood='#a87c54',dark='#242a34',trim='#414c59',cyan='#66e8f7';
export const developerDesk=[
 b(1.5,.07,.76,0,.565,0,wood),
 ...sides.flatMap(x=>sides.map(z=>b(.055,.53,.055,x*.69,.265,z*.32,dark))),
 b(1.35,.05,.045,0,.27,-.32,trim),b(1.42,.022,.022,0,.515,.365,cyan,true)
];
export const terminalMonitor=[
 b(.48,.29,.045,0,.215,-.045,dark),b(.444,.254,.009,0,.215,-.017,'#244254',true),
 b(.035,.09,.04,0,.045,-.045,trim),b(.25,.025,.18,0,.0125,0,trim),b(.38,.008,.008,0,.328,-.01,cyan,true)
];
export const simpleKeyboard=[b(.32,.025,.13,0,.0125,0,dark),
 ...Array.from({length:3},(_,r)=>Array.from({length:7},(_,c)=>b(.03,.008,.022,-.13+c*.041,.029,-.04+r*.039,c%3===0?'#758393':'#c3c9cc'))).flat()];
export const spaceRobot=(accent)=>[
 b(.095,.065,.065,0,.09,0,accent),b(.11,.085,.09,0,.165,0,'#8796ac'),
 b(.12,.065,.011,0,.17,.048,dark),b(.017,.024,.018,0,.220,0,accent),
 ...sides.flatMap(s=>[b(.022,.055,.04,s*.026,.0525,0,trim),b(.025,.065,.04,s*.065,.095,0,'#a5b7c8'),b(.022,.018,.006,s*.028,.177,.056,accent,true)])
];
export const propCollections={developerDesk,terminalMonitor,simpleKeyboard};
export function officeRoleColor(role){return ({lead:'#c4a4ff',developer:'#65c6ff',qa:'#6ce6ad',devops:'#ffae77',designer:'#f7a5cf',reviewer:'#ffe29b'})[role]??'#b7c7e8';}
export function officePlan(staff){
 const placed=staff.filter(officePlaced),waiting=staff.filter(m=>!officePlaced(m));
 const columnCount=placed.length<=4?2:3,slotCount=Math.max(4,placed.length),rowCount=Math.ceil(slotCount/columnCount);
 const w=placed.length>4?13.3:11.4,depth=Math.max(9.35,5.0+rowCount*2.0,8+Math.ceil(waiting.length/3)*.9);
 const desks=Array.from({length:slotCount},(_,i)=>({id:placed[i]?.id??null,x:-w/2+1.65+(i%columnCount)*2.13,z:-depth/2+1.62+Math.floor(i/columnCount)*1.85}));
 const entrance={x:-w/2+2.0,z:depth/2-1.66};
 const reception=waiting.map((m,i)=>({id:m.id,x:entrance.x+(i%3-1)*.66,z:entrance.z+.21-Math.floor(i/3)*.55}));
 const entertainment={x:w/2+2.0,z:depth/2-1.8,w:4.0,d:3.4,entrance:{x:w/2+.05,z:depth/2-3.14}};
 const side=Math.ceil(Math.max(w+entertainment.w,depth+3.4)*2)/2;
 const outer={side,minX:-w/2,maxX:-w/2+side,minZ:-depth/2,maxZ:-depth/2+side,x:-w/2+side/2,z:-depth/2+side/2};
 return {desks,reception,w,depth,outer,entertainment,meeting:{x:w/2-2.70,z:-depth/2+2.1},lounge:{x:w/2-2.65,z:depth/2-1.8},entrance};
}
// Scene-only typing animation, anchored to the visible keyboard. Two
// mechanical fingers per hand; alternate key taps only during real work.
export function keyboardTap(now=0,index=0,fixed=false){
 if(fixed)return .4;
 const phase=Math.max(0,Number(now)||0)/135+index*Math.PI*.88;
 return Math.max(0,Math.cos(phase))**4;
}
export function buildKeyboardTypingRig(T,parent,box,{accent='#a5b7c8',shell='#414c59',shoulderY=.32,shoulderX=.245,reach=.46}={}){
 const root=new T.Group();root.visible=false;parent.add(root);
 const axis=new T.Vector3(0,1,0),delta=new T.Vector3(),start=new T.Vector3(),end=new T.Vector3();
 const hands=[-1,1].map(side=>{
  const upper=box(root,.075,.15,.085,0,0,0,shell);
  const fore=box(root,.067,.15,.075,0,0,0,accent);
  const palm=new T.Group();root.add(palm);
  box(palm,.090,.050,.088,0,0,0,accent);
  const fingers=[-1,1].map(offset=>box(palm,.027,.033,.078,offset*.022,-.012,.045,shell));
  return {side,upper,fore,palm,fingers};
 });
 function segment(part,a,b,w,d){
  start.set(...a);end.set(...b);delta.subVectors(end,start);
  part.position.copy(start).addScaledVector(delta,.5);part.scale.set(w,Math.max(.001,delta.length()),d);part.quaternion.setFromUnitVectors(axis,delta.normalize());
 }
 return {root,hands,update(active,now,fixed=false,{keyY=.39,keyReach=reach}={}){
  root.visible=Boolean(active);
  if(!active)return false;
  for(const [i,h] of hands.entries()){
   const side=h.side,tap=keyboardTap(now,i,fixed);
   const hand=[side*.084,keyY+.033-tap*.018,keyReach-.045],elbow=[side*.18,keyY-.035,keyReach*.45];
   segment(h.upper,[side*shoulderX,shoulderY,0],elbow,.075,.085);
   segment(h.fore,elbow,hand,.067,.075);
   h.palm.position.set(...hand);
   h.fingers.forEach((finger,j)=>{finger.position.y=-.012-.016*keyboardTap(now,i+j*.55,fixed);});
  }
  return true;
 }};
}
