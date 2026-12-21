const moods=['rest','look','play','stretch','charge'];
const bounded=x=>Number.isFinite(x)?Math.max(0,Math.min(.999999999,x)):0;
export function createOfficeIdleDirector({random=Math.random}={}){
 const actors=new Map();
 const draw=()=>bounded(random());
 const choose=(previous,avoid)=>{
  const opts=moods.filter(m=>m!==previous&&m!==avoid);
  return opts[Math.floor(draw()*opts.length)];
 };
 return {
  clear(){actors.clear();},
  prune(ids){const keep=new Set(ids);for(const id of actors.keys())if(!keep.has(id))actors.delete(id);},
  sample(member,now,{x,y,width,enabled=true,avoid=null}={}){
   if(!enabled||member?.state!=='idle'||member.inConversation||!Number.isFinite(now)){
    if(member?.id)actors.delete(member.id);
    return null;
   }
   let one=actors.get(member.id);
   if(!one||now>=one.until||now<one.started){
    const mood=choose(one?.mood,avoid);
    one={mood,started:now,until:now+2600+Math.floor(draw()*3800),side:draw()<.5?-1:1,offset:Math.floor(draw()*12)};
    actors.set(member.id,one);
   }
   const span=one.mood==='play'||one.mood==='charge'?Math.max(8,Math.min(25,(width-62)*.22)):0;
   return {mood:one.mood,x:x+one.side*span,y:y+(span?10:0),face:one.mood==='look'?(Math.floor((now-one.started)/850)%2?one.side:-one.side):0,poseOffset:one.offset};
  }
 };
}
