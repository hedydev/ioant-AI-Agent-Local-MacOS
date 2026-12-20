import {isDeliveryCommit} from './team-delivery-evidence.mjs';
import {planKey} from './team-plan-tree.mjs';
const keys=['id','requestRevision','version','phaseId','targetId','baseCommit'];
export function projectAutonomousDelivery({pipeline,projectKey,policy,plans=[],requests=[],now=Date.now()}){
 const scope=policy?.deliveryScope;
 if(!pipeline||!scope||policy.authorized!==true||!planKey(scope.id)||!planKey(scope.phaseId)||!planKey(scope.targetId)||
   !isDeliveryCommit(scope.baseCommit)||![scope.requestRevision,scope.version].every(n=>Number.isSafeInteger(n)&&n>=1))return null;
 const plan=plans.find(p=>p.requestId===scope.id&&p.requestRevision===scope.requestRevision&&p.version===scope.version&&p.state==='finalized');
 const phase=plan?.nodes.find(n=>n.id===scope.phaseId&&n.kind==='phase');
 const request=requests.find(r=>r.id===scope.id&&r.revision===scope.requestRevision&&r.state==='approved');
 if(!phase||!request)return null;
 const row=pipeline.status(projectKey,scope.id);
 const proposal=Object.fromEntries(keys.map(k=>[k,scope[k]]));
 const title=request.body.replace(/\s+/g,' ').trim().slice(0,72);
 const common={title,phaseTitle:phase.title,version:scope.version};
 if(!row)return policy.deliveryPaused===true?null:{...common,state:'approval',proposal};
 if(keys.some(k=>row[k]!==scope[k]))return {...common,state:'scope_changed'};
 const verified=row.state==='ready'&&row.expiresAt>now&&policy.deliveryPaused!==true;
 return {...common,state:row.state==='ready'&&!verified?'expired':policy.deliveryPaused===true?'paused':row.state,
  step:row.step,testsPassed:row.testsPassed??null,...(verified?{url:row.url,expiresAt:row.expiresAt}:{}),
  ...(typeof row.candidate==='string'?{shortCommit:row.candidate.slice(0,7)}:{})};
}
