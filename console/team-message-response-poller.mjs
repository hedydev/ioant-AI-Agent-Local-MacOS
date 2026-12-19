// Poll only already registered local response lanes, never replay submission.
export function createMessageResponsePoller({members,execution,delivery,shouldPoll,clock=Date.now,intervalMs=10000,onError=()=>{}}){
 const last=new Map();
 return async projectKey=>{
  const waiting=members.list(projectKey).map(m=>execution.active(projectKey,m.id)).filter(l=>
   l?.kind==='message'&&['running','uncertain'].includes(l.state)&&shouldPoll(l));
  const now=clock();
  for(const [id,t] of last)if(now-t>300000)last.delete(id);
  const lane=waiting.filter(l=>!last.has(l.id)||now-last.get(l.id)>=intervalMs)
   .sort((a,b)=>(last.get(a.id)??0)-(last.get(b.id)??0)||a.updated_at-b.updated_at)[0];
  if(!lane)return null;
  last.set(lane.id,now);
  try{return await delivery.reconcile(projectKey,lane.id,{});}
  catch(e){if(e.message!=='message_completion_unverified')onError({projectKey,memberId:lane.member,error:e});return null;}
 };
}
