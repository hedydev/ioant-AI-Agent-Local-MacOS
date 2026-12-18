export function createTeamCommunicationTools({members,profiles,organization,mailbox,resolveIdentity,authorizeProject}={}){
 if(!members||!profiles||!organization||!mailbox||typeof resolveIdentity!=='function'||typeof authorizeProject!=='function')throw Error('communication_dependencies_required');
 const prefix='openclaw_team_';
 const str={type:'string'};
 const specs={directory:{},my_relationships:{},message_send:{recipient:str,requestKey:str,type:str,body:str,replyTo:str},message_inbox:{limit:{type:'integer',minimum:1,maximum:100}},message_ack:{id:str}};
 const required={message_send:['recipient','requestKey','type','body'],message_ack:['id']};
 return {
  catalog:()=>Object.entries(specs).map(([k,properties])=>({name:prefix+k,description:'Authenticated employee '+k,inputSchema:{type:'object',additionalProperties:false,properties,required:required[k]??[]}})),
  async call(name,args,principal){
   const k=name.slice(prefix.length);
   if(!name.startsWith(prefix)||!Object.hasOwn(specs,k)||!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(a=>!Object.hasOwn(specs[k],a))||(required[k]??[]).some(a=>!Object.hasOwn(args,a)))throw Error('invalid_communication_arguments');
   const i=await resolveIdentity(principal);
   if(i?.verified!==true||await authorizeProject(i.projectKey)!==true)throw Error('communication_identity_unverified');
   const m=members.get(i.projectKey,i.memberId);
   if(!m||m.generation!==i.generation||m.session_key!==i.sessionKey||!['idle','working'].includes(m.state))throw Error('communication_session_stale');
   const p=i.projectKey,id=m.id;
   if(k==='directory')return members.list(p).map(v=>({id:v.id,name:v.name,role:v.role,state:v.state,responsibilities:profiles.get(p,v.role)?.responsibilities??''}));
   if(k==='my_relationships')return organization.relationships(p,id);
   if(k==='message_send')return mailbox.send(p,id,args);
   if(k==='message_inbox')return mailbox.inbox(p,id,args);
   if(k==='message_ack')return {acknowledged:mailbox.acknowledge(p,id,args.id)};
  }
 };
}
