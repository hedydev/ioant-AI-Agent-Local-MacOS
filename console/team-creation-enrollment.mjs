import {parseChatGPTSessionUrl,assertChatProjectBinding} from './team-chat-url.mjs';
import {verifyChatDockMembership} from './team-chatdock-verification.mjs';

// Internal coordinator. Creates an enrollment proposal, never binds or grants access.
export function createTeamCreationEnrollment({store,members,client,enrollment,authorizeProject}={}){
 if(!store||!members||!client||typeof enrollment?.prepare!=='function'||typeof authorizeProject!=='function')throw Error('creation_enrollment_dependencies_required');
 return async function prepare(projectKey,requestId){
  if(await authorizeProject(projectKey)!==true)throw Error('project_not_authorized');
  const row=store.get(projectKey,requestId);
  if(row.state!=='complete')throw Error('creation_not_verified');
  const url='https://chatgpt.com/g/'+row.project_id+'/c/'+row.conversation_id;
  const parsed=assertChatProjectBinding(parseChatGPTSessionUrl(url),row.project_id);
  if(parsed.chatId!==row.conversation_id)throw Error('creation_not_verified');
  const member=members.get(projectKey,row.member_id);
  const eligible=m=>(m?.state==='unbound'||m?.state==='replacement_pending'&&members.hasIdleReplacement?.(projectKey,row.member_id,m.generation)===true)&&m.session_key===null&&m.task_id===null&&m.generation+1===row.generation;
  if(!eligible(member))throw Error('creation_employee_stale');
  const evidence=await verifyChatDockMembership(client,{accountId:row.account_id,projectId:row.project_id,conversationId:row.conversation_id});
  if(!evidence.verified)throw Error('creation_membership_unverified');
  if(await authorizeProject(projectKey)!==true)throw Error('project_not_authorized');
  if(!eligible(members.get(projectKey,row.member_id)))throw Error('creation_employee_stale');
  return enrollment.prepare(projectKey,{memberId:row.member_id,expectedGeneration:member.generation,url:parsed.url});
 };
}
