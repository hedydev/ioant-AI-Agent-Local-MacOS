// Local owner console client; uses the same origin and session as the
// existing BR owner UI. No credential is logged or persisted; no generic
// operator forwarding or implicit approval/retry.
import {pathToFileURL} from 'node:url';
export async function createAssistantHrClient({origin='http://127.0.0.1:18542',fetchImpl=fetch}={}){
 if(!/^http:\/\/127\.0\.0\.1:[0-9]{1,5}$/.test(origin))throw Error('assistant_hr_loopback_required');
 const get=await fetchImpl(origin+'/autonomous',{redirect:'error',signal:AbortSignal.timeout(5000)});if(!get.ok)throw Error('assistant_hr_owner_console_unavailable');
 const html=await get.text(),token=html.match(/<meta name="console-token" content="([a-f0-9]{64})"/)?.[1];
 if(!token)throw Error('assistant_hr_owner_session_unavailable');
 async function call(input){
  const r=await fetchImpl(origin+'/api/team/operator',{method:'POST',redirect:'error',cache:'no-store',
   headers:{'content-type':'application/json','x-console-token':token,origin},
   body:JSON.stringify(input),signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error('assistant_hr_owner_action_'+r.status);
  const result=await r.json();if(result?.state==='blocked')throw Error('assistant_hr_action_blocked');return result;
 }
 const project=p=>{if(typeof p!=='string'||!/^[-_a-zA-Z0-9]{1,128}$/.test(p))throw Error('assistant_hr_project_required');return p;};
 return {
  async list(p){project(p);const result=await call({action:'secretaryDashboard'});const target=result.projects?.find(r=>r.projectKey===p);if(!target?.hr||target.unavailable)throw Error('assistant_hr_project_unavailable');return target.hr;},
  enroll(p,{requestId,slot,memberId,expectedGeneration,confirm}){if(confirm!==true)throw Error('assistant_hr_confirmation_required');return call({action:'advanceApprovedAssistantEnrollment',projectKey:project(p),requestId,slot,memberId,expectedGeneration,confirm});},
  review(p,{memberId,expectedGeneration,successorId,expectedDigest,decision,note,confirm}){if(confirm!==true)throw Error('assistant_hr_confirmation_required');return call({action:'reviewAssistantSuccession',projectKey:project(p),memberId,expectedGeneration,successorId,expectedDigest,decision,note,confirm});}
 };
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
 const [mode,p,arg]=process.argv.slice(2),client=await createAssistantHrClient();
 if(!['list','enroll','review'].includes(mode))throw Error('usage: list|enroll|review <project> [JSON]');
 const result=mode==='list'?await client.list(p):await client[mode](p,JSON.parse(arg??'{}'));
 console.log(JSON.stringify(result));
}
