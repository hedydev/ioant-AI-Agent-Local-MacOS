export function createTeamMessageScheduler({members,mailbox,execution,delivery,onError=()=>{}}={}){
 if(!members||!mailbox||!execution||!delivery)throw Error('message_scheduler_dependencies_required');
 const cursors=new Map();
 return {async tick(projectKey,{maxAttempts=4}={}){
  if(!Number.isSafeInteger(maxAttempts)||maxAttempts<1||maxAttempts>100)throw Error('invalid_message_budget');
  const results=[];
  const rows=members.list(projectKey);const offset=rows.length?(cursors.get(projectKey)??0)%rows.length:0;
  for(let i=0;i<rows.length;i++){
   const m=rows[(offset+i)%rows.length];
   if(results.length>=maxAttempts)break;
   cursors.set(projectKey,(offset+i+1)%rows.length);
   if(!m.session_key||!['idle','working','waiting'].includes(m.state)||execution.active(projectKey,m.id))continue;
   const pending=mailbox.inbox(projectKey,m.id,{limit:100});
   const message=pending.find(v=>{const prior=execution.find(projectKey,m.id,m.generation,'msg:'+v.id);return !prior||prior.state==='cancelled';});
   if(!message)continue;
   try{const result=await delivery.deliver(projectKey,message);results.push({memberId:m.id,messageId:message.id,...result});}
   catch(e){onError({projectKey,memberId:m.id,error:e});results.push({memberId:m.id,messageId:message.id,state:'blocked'});}
  }
  return results;
 }};
}
