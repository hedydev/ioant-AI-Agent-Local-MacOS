export function createTeamWaitEscalation({waits,members,organization,mailbox,events}={}){
 if(!waits||!members||!organization||!mailbox||!events)throw Error('wait_escalation_dependencies_required');
 return {tick(projectKey){
  const results=[];
  for(const w of waits.list(projectKey).filter(w=>w.state==='timed_out')){
   const member=members.get(projectKey,w.waiter);
   const current=member?.generation===w.generation;
   const eligible=id=>{const m=members.get(projectKey,id);return id!==w.waiter&&id!==w.recipient&&m&&['idle','working','waiting'].includes(m.state);};
   const supervisors=current?organization.relationships(projectKey,w.waiter).superiors.filter(e=>e.scope==='project'||e.scope===member.task_id).map(e=>e.superior).filter(eligible):[];
   const lead=members.list(projectKey).find(m=>m.role==='lead'&&eligible(m.id));
   const recipient=supervisors[0]??(current?lead?.id:undefined);
   const event=events.publish({projectKey,eventKey:'wait-timeout:'+w.message_id,type:'communication.wait_timeout',payload:{messageId:w.message_id,memberId:w.waiter,generation:w.generation,recipient:w.recipient}});
   // Stable request key prevents repeated alerts after a crash or subsequent tick.
   if(recipient)mailbox.send(projectKey,w.waiter,{recipient,requestKey:'wait-timeout:'+w.message_id,type:'escalation',body:'Reply deadline exceeded for message '+w.message_id+'. Review the blocked dependency and decide next action.'});
   results.push({messageId:w.message_id,supervisor:recipient??null});
  }
  return results;
 }};
}
