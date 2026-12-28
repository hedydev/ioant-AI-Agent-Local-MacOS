import {createHash} from 'node:crypto';
import {onboardingMarkerMatches} from './team-chatdock-enrollment-transport.mjs';
import {employeePersonaPrompt,optionalPersonaAck,parseEmployeePersonaReply} from './team-employee-persona.mjs';
const id=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const target=s=>({projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,sessionKey:s.sessionKey});
const marker=s=>'ACK-ONBOARDING '+s.operationId+' '+s.digest;
function checked(s){return id(s.operationId)&&/^[a-f0-9]{64}$/.test(s.digest||'');}
// Ordinary Chrome onboarding consumes the same exact scoped job receipt as
// owner chat; it cannot open a CDP transport or treat observed-only as verified.
export function createOrdinaryChromeOnboardingTransport({route,resolveScope,personaEnabled=false}){
 if(!route||typeof resolveScope!=='function')throw Error('ordinary_onboarding_dependencies_required');
 const pin=s=>{const p=resolveScope(s);return p?.projectKey===s.projectKey&&p.memberId===s.memberId&&p.generation===s.generation&&p.conversationId===s.sessionKey?p:null;};
 const validPacket=s=>checked(s)&&s.packet?.digest===s.digest&&s.packet.employee?.projectKey===s.projectKey&&s.packet.employee.memberId===s.memberId&&s.packet.employee.generation===s.generation;
 const textFor=s=>'Employee onboarding only. No tools or external actions. Read this identity, operating guide and project context for the bound employee. Acknowledge receipt, not work completion. '+(personaEnabled?employeePersonaPrompt()+'First line (copy exactly): ':'Reply exactly: ')+marker(s)+'\nPacket: '+JSON.stringify(s.packet);
 const exactPin=(a,b)=>a&&b&&['projectKey','memberId','generation','accountId','projectId','conversationId'].every(k=>a[k]===b[k]);
 return Object.freeze({
  async send(s){if(!validPacket(s))throw Error('ordinary_onboarding_packet_mismatch');const p=pin(s);if(!p||!route.available(p))throw Error('ordinary_onboarding_scope_denied');const text=textFor(s);if(text.length>22000)throw Error('ordinary_onboarding_packet_too_large');const r=await route.submit(p,{requestId:s.operationId,text});if(!r||['not_started','not_submitted','uncertain'].includes(r.state))throw Error('ordinary_onboarding_not_confirmed');return r;},
  async inspectNotSubmitted(s){
   if(!validPacket(s))return false;
   const p=pin(s);if(!p||!route.available(p))return false;
   const result=await route.inspect(p,s.operationId),r=result?.receipt;
   const hash=createHash('sha256').update(JSON.stringify([textFor(s).trim(),'instant'])).digest('hex');
   return result?.state==='not_submitted'&&r?.state==='not_submitted'&&r.submitted===false&&r.verifiedCompletion===false&&r.eligibleForAutomation===false&&r.reply===null&&!r.userTurnId&&!r.replyTurnId&&r.requestId===s.operationId&&r.profileId===p.accountId&&r.projectId===p.projectId&&r.conversationId===s.sessionKey&&r.modelMode==='instant'&&r.payloadFingerprint===hash&&exactPin(p,pin(s));
  },
  async inspect(s){if(!checked(s))return null;const p=pin(s);if(!p)return null;const result=await route.inspect(p,s.operationId),r=result?.receipt;if(result?.state!=='complete'||r?.eligibleForAutomation!==true||r.requestId!==s.operationId||r.profileId!==p.accountId||r.projectId!==p.projectId||r.conversationId!==s.sessionKey||r.modelMode!=='instant'||r.modelVerified!==true||!pin(s))return null;const persona=personaEnabled?parseEmployeePersonaReply(r.reply,marker(s)):null;if(!onboardingMarkerMatches(r.reply,marker(s))&&!(personaEnabled&&optionalPersonaAck(r.reply,marker(s))))return null;return {...target(s),operationId:s.operationId,digest:s.digest,verified:true,completed:true,acknowledged:true,verifiedInstant:true,actualModel:null,...(persona?{persona}:{})};}
 });
}
