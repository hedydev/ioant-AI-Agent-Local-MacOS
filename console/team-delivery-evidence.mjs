const commit=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
export const isDeliveryCommit=commit;

export function readDeliveryEvidence(e,run,now){
 if(e?.verified!==true||e.operationId!==run.operationId||e.projectKey!==run.projectKey||
    e.targetId!==run.targetId||e.step!==run.step||!['passed','failed'].includes(e.outcome))return null;
 if(['implement','repair'].includes(run.step)){
  const base=run.step==='repair'?run.candidate:run.baseCommit;
  if(e.outcome!=='passed'||e.baseCommit!==base||!commit(e.commit)||e.commit===base)return null;
  return {next:'verify',patch:{candidate:e.commit}};
 }
 if(e.commit!==run.candidate)return null;
 if(run.step==='verify'){
  if(!Number.isSafeInteger(e.testsPassed)||!Number.isSafeInteger(e.testsFailed)||e.testsPassed<0||e.testsFailed<0)return null;
  if(e.outcome==='failed'&&e.testsFailed>0)
   return run.repairCount===0?{next:'repair',patch:{repairCount:1}}:{terminal:'blocked',patch:{reason:'verification_failed'}};
  if(e.outcome!=='passed'||e.testsFailed!==0||e.testsPassed===0||e.browserVerified!==true)return null;
  return {next:'preview',patch:{testsPassed:e.testsPassed}};
 }
 if(run.step!=='preview'||e.outcome!=='passed'||e.httpVerified!==true||!Number.isSafeInteger(e.expiresAt)||
    e.expiresAt<=now||e.expiresAt>now+86_400_000||typeof e.url!=='string'||!/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}\/$/.test(e.url))return null;
 let url;try{url=new URL(e.url);}catch{return null;}
 return {terminal:'ready',patch:{url:url.href,expiresAt:e.expiresAt}};
}
