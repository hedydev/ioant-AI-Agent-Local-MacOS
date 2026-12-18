import {productProgress} from './team-product-progress.mjs';
export function productAttention({requests,reports,tasks}){
 const proposals=[],acceptance=[],reportWork=[],blocked=[];
 for(const r of requests){
  const report=reports.find(x=>x.request_id===r.id&&x.approved_revision===r.revision);
  const progress=productProgress(r,tasks);
  if(r.state==='proposed')proposals.push({id:r.id,revision:r.revision});
  if(report?.state==='submitted')acceptance.push({id:r.id,revision:report.revision});
  if(progress.state==='tasks_completed'&&(!report||report.state==='revision_requested'))reportWork.push({id:r.id,revision:r.revision,reportRevision:report?.revision??0});
  if(['attention_required','activation_pending'].includes(progress.state))blocked.push({id:r.id,state:progress.state});
 }
 return {proposals,acceptance,reportWork,blocked};
}
