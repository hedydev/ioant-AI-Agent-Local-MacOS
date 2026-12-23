export function createTeamCommunicationTools({members,profiles,organization,mailbox,waits,staffing,enrollmentFollowups,secretary,resolveIdentity,authorizeProject}={}){
 if(!members||!profiles||!organization||!mailbox||typeof resolveIdentity!=='function'||typeof authorizeProject!=='function')throw Error('communication_dependencies_required');
 const prefix='openclaw_team_';
 const str={type:'string'};
 const specs={directory:{},my_relationships:{},message_send:{recipient:str,requestKey:str,type:str,body:str,replyTo:str},message_inbox:{limit:{type:'integer',minimum:1,maximum:100}},message_ack:{id:str}};
 if(typeof enrollmentFollowups==='function')specs.my_enrollment_followups={};
 if(waits){specs.message_wait={messageId:str,timeoutMs:{type:'integer',minimum:1000,maximum:86400000}};specs.my_waits={};}
 if(staffing){specs.staffing_request={requestKey:str,role:str,count:{type:'integer',minimum:1,maximum:100},reason:str};specs.my_staffing_requests={};}
 if(secretary){specs.secretary_request={requestKey:str,action:str,taskRef:str,summary:str,inputDigest:str,inputText:{type:'string',maxLength:8000}};specs.mcp_secretary_request=specs.secretary_request;specs.secretary_status={id:str};}
 const required={message_send:['recipient','requestKey','type','body'],message_ack:['id'],message_wait:['messageId'],staffing_request:['requestKey','role','count','reason'],secretary_request:['requestKey','action','taskRef','summary','inputDigest'],mcp_secretary_request:['requestKey','action','taskRef','summary','inputDigest'],secretary_status:['id']};
 return {
  catalog:()=>Object.entries(specs).map(([k,properties])=>({name:prefix+k,description:'Authenticated employee '+k,inputSchema:{type:'object',additionalProperties:false,properties,required:required[k]??[]}})),
  async call(name,args,principal){
   const k=name.slice(prefix.length);
   if(!name.startsWith(prefix)||!Object.hasOwn(specs,k)||!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(a=>!Object.hasOwn(specs[k],a))||(required[k]??[]).some(a=>!Object.hasOwn(args,a)))throw Error('invalid_communication_arguments');
   const i=await resolveIdentity(principal);
   if(i?.verified!==true||await authorizeProject(i.projectKey)!==true)throw Error('communication_identity_unverified');
   const m=members.get(i.projectKey,i.memberId);
   if(!m||m.generation!==i.generation||m.session_key!==i.sessionKey||!['idle','working','waiting'].includes(m.state))throw Error('communication_session_stale');
   const p=i.projectKey,id=m.id;
   if(k==='secretary_request'||k==='mcp_secretary_request'){if(!secretary.isEnabled(p))throw Error('secretary_project_denied');return secretary.employeeSubmit(i,args,k==='mcp_secretary_request'?'mcp':'team');}
   if(k==='secretary_status'){if(!secretary.isEnabled(p))throw Error('secretary_project_denied');return secretary.employeeStatus(i,args.id);}
   if(k==='my_enrollment_followups')return enrollmentFollowups(p,id,m.generation);
   if(k==='directory')return members.list(p).map(v=>({id:v.id,name:v.name,role:v.role,state:v.state,responsibilities:profiles.get(p,v.role)?.responsibilities??''}));
   if(k==='my_relationships')return organization.relationships(p,id);
   if(k==='staffing_request'){if(m.role!=='lead')throw Error('staffing_lead_required');return staffing.request(p,id,args);}
   if(k==='my_staffing_requests')return staffing.list(p).filter(v=>v.requester===id);
   if(k==='message_wait')return waits.begin(p,id,{...args,generation:m.generation});
   if(k==='my_waits')return waits.list(p).filter(w=>w.waiter===id);
   if(k==='message_send'){const msg=typeof mailbox.sendAuthenticated==='function'?mailbox.sendAuthenticated(p,id,args,i):mailbox.send(p,id,args);if(msg.reply_to)waits?.noticeReply(p,msg);return msg;}
   if(k==='message_inbox')return mailbox.inbox(p,id,args);
   if(k==='message_ack')return {acknowledged:mailbox.acknowledge(p,id,args.id)};
  }
 };
}
