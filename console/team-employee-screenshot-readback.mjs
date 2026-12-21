import {createHash} from 'node:crypto';
import {resolveScreenshotEmployeeBindings} from './team-employee-screenshot-bindings.mjs';
import {createScreenshotEvidenceScope,inspectEmployeeScreenshot} from './team-employee-screenshot-proof.mjs';

// The caller supplies registry-verified employee bindings from the Team
// service. Provider reads never accept caller-supplied receipts or URLs.
export function createEmployeeScreenshotReadback({client,stores,resolveBinding=scope=>resolveScreenshotEmployeeBindings(stores,scope),clock=Date.now}){
 if(typeof client?.jobByRequest!=='function'||typeof client?.conversation!=='function'||typeof resolveBinding!=='function')
   throw Error('screenshot_readback_not_configured');
 const uncertain=(reason)=>({state:'uncertain',reason,canRetry:false});
 const bindingFor=async scope=>{try{return await resolveBinding(scope);}catch{return null;}};
 return async function readback(input){
  const scope=createScreenshotEvidenceScope(input);
  const inspect=(binding,providerJob,conversation)=>inspectEmployeeScreenshot({scope,binding,providerJob,conversation,
    now:clock(),hashSyntheticAnswer:x=>createHash('sha256').update(x,'utf8').digest('hex')});
  const binding=await bindingFor(scope);
  const qualification=inspect(binding);
  if(qualification.state==='blocked')return qualification;
  let data;try{data=await client.jobByRequest(scope.accountId,scope.requestId);}
  catch(e){if(e?.message==='chatdock_http_404')return qualification;return uncertain('provider_job_read_failed');}
  const delivery=inspect(binding,data?.job);
  if(delivery.state!=='delivered')return delivery;
  let history;try{history=await client.conversation(scope.accountId,scope.recipientChatId);}catch{return delivery;}
  const fresh=await bindingFor(scope);
  return inspect(fresh,data.job,history?.conversation);
 };
}
