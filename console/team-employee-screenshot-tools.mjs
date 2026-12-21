import {createEmployeeScreenshotReadback} from './team-employee-screenshot-readback.mjs';
import {resolveScreenshotEmployeeBindings} from './team-employee-screenshot-bindings.mjs';

const statusArgs={type:'object',additionalProperties:false,required:['messageId'],properties:{messageId:{type:'string',minLength:1,maxLength:128}}};
const submitArgs={type:'object',additionalProperties:false,required:['messageId','artifactId'],properties:{
 messageId:statusArgs.properties.messageId,artifactId:{type:'string',minLength:1,maxLength:128}
}};
export const employeeScreenshotTools=Object.freeze([
 {name:'openclaw_team_screenshot_forward',description:'Forward one verified screenshot artifact to the recipient of an existing Team message.',inputSchema:submitArgs},
 {name:'openclaw_team_screenshot_status',description:'Read the receipt for a screenshot on a Team message; never resend.',inputSchema:statusArgs}
]);

export async function callEmployeeScreenshotTool(name,args,actor,{stores,transfers,authorize}){
 if(!transfers||actor?.verified!==true||!args||Array.isArray(args)||typeof args!=='object'||
    typeof args.messageId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(args.messageId)||
    await authorize(actor.projectKey,actor)!==true)throw Error('screenshot_tool_not_authorized');
 const m=stores.mailbox.get(actor.projectKey,args.messageId);
 if(!m||![m.sender,m.recipient].includes(actor.memberId))throw Error('screenshot_tool_message_denied');
 const member=stores.members.get(actor.projectKey,actor.memberId);
 if(!member?.session_key||member.session_key!==actor.sessionKey||member.generation!==actor.generation)throw Error('screenshot_tool_binding_changed');
 if(name==='openclaw_team_screenshot_status'&&Object.keys(args).sort().join(',')==='messageId')
  return (await transfers.reconcile(actor.projectKey,args.messageId))??{state:'not_observed',canRetry:false};
 if(name==='openclaw_team_screenshot_forward'&&Object.keys(args).sort().join(',')==='artifactId,messageId'&&actor.memberId===m.sender&&
    typeof args.artifactId==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(args.artifactId))
  return transfers.submit(actor,args);
 throw Error('screenshot_tool_invalid');
}

// The local artifact resolver and scoped native send capability are injected
// by the operator's provider configuration. Merely loading this module does
// not enable access to the filesystem, ChatGPT, or a remote upload endpoint.
export function createEmployeeScreenshotTransport({stores,client,postScopedAttachment,resolveArtifact}={}){
 if(typeof resolveArtifact!=='function'||typeof postScopedAttachment!=='function')throw Error('screenshot_transport_not_configured');
 const readback=createEmployeeScreenshotReadback({client,stores});
 return {resolveArtifact,readback,post:async({scope,bytes,modelMode,revalidate,senderName,senderRole,recipientName,recipientRole})=>{
  if(modelMode!=='instant'||!resolveScreenshotEmployeeBindings(stores,scope))throw Error('screenshot_transport_binding_unverified');
  const header={
   from:{memberId:scope.senderMemberId,name:senderName,role:senderRole,generation:scope.senderGeneration},
   to:{memberId:scope.recipientMemberId,name:recipientName,role:recipientRole,generation:scope.recipientGeneration},
   branch:scope.branch
  };
  const ack={schema:1,requestId:scope.requestId,taskId:scope.taskId,commit:scope.commit};
  const text='Work screenshot evidence. Sender and recipient: '+JSON.stringify(header)+
   '. Inspect the attached image against the pinned task and source commit. Do not guess about unreadable contents or take external actions. Reply only JSON with these fixed fields '+JSON.stringify(ack)+
   ' and kind read_reported, unavailable, or revision_mismatch.';
  const result=await postScopedAttachment({accountId:scope.accountId,projectId:scope.providerProjectId,conversationId:scope.recipientChatId,
   requestId:scope.requestId,modelMode,text,attachments:[{...scope.attachment,dataBase64:bytes.toString('base64')}]},{revalidate});
  const job=result?.job;
  if(job?.requestId!==scope.requestId||job?.accountId!==scope.accountId||job?.projectId!==scope.providerProjectId||
     job?.conversationId!==scope.recipientChatId)throw Error('screenshot_transport_ack_unverified');
  return {jobId:job.id};
 }};
}
