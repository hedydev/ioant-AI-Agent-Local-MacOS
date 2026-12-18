export function createTeamMessageScheduler({members,mailbox,execution,delivery,onError=()=>{}}={}){
 if(!members||!mailbox||!execution||!delivery)throw Error('message_scheduler_dependencies_required');
 return {async tick(projectKey,{maxAttempts=4}={}){
  if(!Number.isSafeInteger(maxAttempts)||maxAttempts<1||maxAttempts>100)throw Error('invalid_message_budget');
  const results=[];
  for(const m of members.list(projectKey)){
   if(results.length>=maxAttempts)break;
   if(!m.session_key||!['idle','working','waiting'].includes(m.state)||execution.active(projectKey,m.id))continue;
   const pending=mailbox.inbox(projectKey,m.id,{limit:100});
   const message=pending.find(v=>!execution.find(projectKey,m.id,m.generation,'msg:'+v.id));
   if(!message)continue;
   try{const result=await delivery.deliver(projectKey,message);results.push({memberId:m.id,messageId:message.id,...result});}
   catch(e){onError({projectKey,memberId:m.id,error:e});results.push({memberId:m.id,messageId:message.id,state:'blocked'});}
  }
  return results;
 }};
}
