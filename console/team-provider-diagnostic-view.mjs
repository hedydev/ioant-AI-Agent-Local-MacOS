// Defense in depth: the Team console only forwards known diagnostic fields.
const JOB=new Set(['queued','submitting','sent','streaming','complete','error','uncertain','stopped']);
const PHASE=new Set(['queued','preparing','uploading','waiting_sync','thinking','replying','confirming','complete','failed']);
const SESSION=new Set(['ready','stopped','expired','login_required','authenticating','login_pending','error','logged_out']);
const READ=new Set(['ok','authorization','rate_limited','network_unverified','upstream_error','read_failed']);
const bounded=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max?v:null;
export function teamProviderDiagnosticView(x){
 if(x?.schema!==1||x.windowMinutes!==15||!bounded(x.checkedAt,9000000000000)||!x.session)return null;
 const counts=x.counters??{},operations=[];
 for(const row of (Array.isArray(x.operations)?x.operations:[]).slice(0,12)){
  if(!bounded(row?.at,9000000000000)||Math.abs(x.checkedAt-row.at)>901500)continue;
  if(row.operation==='conversation_read'&&READ.has(row.result))operations.push({
   operation:'conversation_read',at:row.at,durationMs:bounded(row.durationMs,300000),status:bounded(row.status,599),result:row.result
  });
  if(row.operation==='provider_job'&&JOB.has(row.state))operations.push({
   operation:'provider_job',at:row.at,state:row.state,phase:PHASE.has(row.phase)?row.phase:null,
   observedMs:bounded(row.observedMs,900000),sinceLastEventMs:bounded(row.sinceLastEventMs,900000),
   phases:(Array.isArray(row.phases)?row.phases:[]).slice(0,12).filter(p=>PHASE.has(p?.phase)).map(p=>({phase:p.phase,durationMs:bounded(p.durationMs,900000)}))
  });
 }
 return {schema:1,checkedAt:x.checkedAt,windowMinutes:15,truncated:x.truncated===true,
  session:{state:SESSION.has(x.session.state)?x.session.state:'unknown',running:x.session.running===true,
   providerAuthorizationReady:x.session.providerAuthorizationReady===true,
   presentation:['visible','headless','stopped'].includes(x.session.presentation)?x.session.presentation:'unknown'},
  counters:Object.fromEntries(['tracked','active','uncertain'].map(k=>[k,bounded(counts[k],5000)])),operations};
}
