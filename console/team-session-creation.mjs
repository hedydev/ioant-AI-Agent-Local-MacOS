import {createHash} from 'node:crypto';
import {createTeamCreationRecovery} from './team-creation-recovery.mjs';

const id=v=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const token=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);

// The creator must be an explicitly configured, authorized provider transport.
// The coordinator never accepts a sender, prompt, URL or permission from UI input.
export function createTeamSessionCreation({store,members,creator,inspection,authorizeScope}={}){
 if(!store||!members||typeof creator?.createConversation!=='function'||typeof creator?.authorize!=='function'||
  typeof inspection?.jobByRequest!=='function'||typeof authorizeScope!=='function')throw Error('session_creation_dependencies_required');
 const recover=createTeamCreationRecovery({store,client:inspection,authorizeScope});
 const eligible=(p,m,g)=>{
  const r=members.get(p,m);
  return r?.generation===g&&r.session_key===null&&r.task_id===null&&
   (r.state==='unbound'||members.hasIdleReplacement?.(p,m,g)===true)?r:null;
 };
 return async function start({projectKey,memberId,expectedGeneration,accountId,projectId,continueEnrollment=false}){
  if(![projectKey,memberId].every(token)||!id(accountId)||!/^g-p-[0-9a-f]{32}$/.test(projectId??'')||
   !Number.isSafeInteger(expectedGeneration)||expectedGeneration<0||expectedGeneration>=Number.MAX_SAFE_INTEGER)
   throw Error('session_creation_scope_invalid');
  const member=eligible(projectKey,memberId,expectedGeneration);
  if(!member)throw Error('session_creation_employee_not_eligible');
  const legacyPlan={accountId,projectId,modelMode:'instant',
   text:'Application enrollment only. You are the assigned project employee for the '+member.role+' role. Do not call tools, assign work or take external actions. Reply: READY.'};
  // Stable opaque correlation for a new employee generation; the same role
  // across different employees cannot accidentally share the same prompt hash.
  // A legacy durable reservation keeps its original digest on recovery.
  const reference=createHash('sha256').update(JSON.stringify([projectKey,memberId,expectedGeneration+1,accountId,projectId])).digest('hex').slice(0,32);
  const correlatedPlan={...legacyPlan,text:legacyPlan.text+' Enrollment reference: '+reference+'.'};
  const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const existing=store.list?.(projectKey).find(row=>row.member_id===memberId&&row.generation===expectedGeneration+1);
  const plan=existing?.payload_digest===hash(legacyPlan)?legacyPlan:correlatedPlan;
  const digest=hash(plan);
  const scope={project_key:projectKey,member_id:memberId,generation:expectedGeneration+1,account_id:accountId,project_id:projectId};
  if(await authorizeScope(projectKey,scope)!==true||await creator.authorize({...scope})!==true)
   throw Error('session_creation_not_authorized');
  if(!eligible(projectKey,memberId,expectedGeneration))throw Error('session_creation_employee_changed');
  const row=store.reserve({projectKey,memberId,generation:scope.generation,accountId,projectId,payloadDigest:digest,continueEnrollment});
  if(row.state!=='reserved')return recover(projectKey,row.request_id);
  store.transition(projectKey,row.request_id,{expectedState:'reserved',state:'submitting',verified:true});
  try{
   // Ignore the POST body as proof. Recovery queries the original request ID.
   await creator.createConversation({...plan,requestId:row.request_id});
  }catch{
   const latest=store.get(projectKey,row.request_id);
   return latest.state==='submitting'?store.transition(projectKey,row.request_id,{expectedState:'submitting',state:'uncertain'}):latest;
  }
  try{return await recover(projectKey,row.request_id);}
  catch{
   const latest=store.get(projectKey,row.request_id);
   if(latest.state==='submitting')return store.transition(projectKey,row.request_id,{expectedState:'submitting',state:'uncertain'});
   return latest;
  }
 };
}
