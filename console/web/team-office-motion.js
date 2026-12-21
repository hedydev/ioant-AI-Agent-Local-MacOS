const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
function point(track,now){
 const phase=clamp((now-track.at)/track.duration,0,1);
 if(phase===1)return {...track.to,walking:false};
 const x=track.from.x+(track.to.x-track.from.x)*phase;
 const y=track.from.y+(track.to.y-track.from.y)*phase;
 const dx=track.to.x-track.from.x;
 return {...track.to,x,y,face:Math.abs(dx)>5?Math.sign(dx):0,walking:true};
}

// Transition only between verified destinations. Initial load, page changes,
// resize and reduced-motion policy never invent walks.
export function createOfficeMotion(){
 const tracks=new Map();
 return {
  clear(){tracks.clear();},
  sample(destinations,now,{snap=false}={}){
   const active=new Set(destinations.map(d=>d.member.id)),poses=[];
   for(const id of tracks.keys())if(!active.has(id))tracks.delete(id);
   for(const to of destinations){
    const id=to.member.id,old=tracks.get(id),prior=old?point(old,now):to;
    const travel=!snap&&old&&old.to.seat!==to.seat&&dist(prior,to)>2;
    const unchanged=!snap&&old&&old.to.seat===to.seat&&old.to.x===to.x&&old.to.y===to.y;
    const track=travel?{from:prior,to,at:now,duration:clamp(dist(prior,to)*4.1,420,1560)}:
     unchanged?{...old,to}:{from:to,to,at:now-1,duration:1};
    tracks.set(id,track);
    poses.push(point(track,now));
   }
   return poses;
  }
 };
}
