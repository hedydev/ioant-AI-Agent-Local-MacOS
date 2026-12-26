// Scene-only typing animation, anchored to the visible keyboard. Two
// mechanical fingers per hand; alternate key taps only during real work.
export function keyboardTap(now=0,index=0,fixed=false){
 if(fixed)return .4;
 const phase=Math.max(0,Number(now)||0)/135+index*Math.PI*.88;
 return Math.max(0,Math.cos(phase))**4;
}
export function buildKeyboardTypingRig(T,parent,box,{accent='#a5b7c8',shell='#414c59',shoulderY=.32,shoulderX=.245,reach=.64}={}){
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
   const hand=[side*.084,keyY+.033-tap*.018,keyReach-.045],elbow=[side*.18,keyY+.09,keyReach*.45];
   segment(h.upper,[side*shoulderX,shoulderY,0],elbow,.075,.085);
   segment(h.fore,elbow,hand,.067,.075);
   h.palm.position.set(...hand);
   h.fingers.forEach((finger,j)=>{finger.position.y=-.012-.016*keyboardTap(now,i+j*.55,fixed);});
  }
  return true;
 }};
}
