export function createTeamMessageScheduler({members,mailbox,execution,delivery,allowDelivery=async()=>true,onError=()=>{}}={}){
 if(!members||!mailbox||!execution||!delivery)throw Error('message_scheduler_dependencies_required');
 const cursors=new Map(),inboxCursors=new Map();
 return {async tick(projectKey,{maxAttempts=4}={}){
  if(!Number.isSafeInteger(maxAttempts)||maxAttempts<1||maxAttempts>100)throw Error('invalid_message_budget');
  const results=[];
  const rows=members.list(projectKey);const offset=rows.length?(cursors.get(projectKey)??0)%rows.length:0;
  for(let i=0;i<rows.length;i++){
   const m=rows[(offset+i)%rows.length];
   if(results.length>=maxAttempts)break;
   cursors.set(projectKey,(offset+i+1)%rows.length);
   if(!m.session_key||!['idle','working','waiting'].includes(m.state)||execution.active(projectKey,m.id))continue;
   const key=JSON.stringify([projectKey,m.id,m.generation]);
   const pending=typeof mailbox.pendingPage==='function'?mailbox.pendingPage(projectKey,m.id,{limit:100,after:inboxCursors.get(key)??null}):mailbox.inbox(projectKey,m.id,{limit:100});
   let message;
   for(const candidate of pending){
    const prior=execution.find(projectKey,m.id,m.generation,'msg:'+candidate.id);
    if((!prior||prior.state==='cancelled')&&await allowDelivery(projectKey,candidate,m.generation)===true){
     message=candidate;break;
    }
   }
   if(!message){if(pending.length===100&&typeof mailbox.pendingPage==='function'){const last=pending.at(-1);inboxCursors.set(key,{created_at:last.created_at,id:last.id});}else inboxCursors.delete(key);continue;}
   inboxCursors.delete(key);
   try{const result=await delivery.deliver(projectKey,message);results.push({memberId:m.id,messageId:message.id,...result});}
   catch(e){onError({projectKey,memberId:m.id,error:e});results.push({memberId:m.id,messageId:message.id,state:'blocked'});}
  }
  return results;
 }};
}
