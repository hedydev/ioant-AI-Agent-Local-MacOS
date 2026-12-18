import {buildTeamTestReceipt} from './team-test-receipt.mjs';
export function createTeamQAService({authorize,resolveTestPlan,verifyExecution,store}={}){
 if([authorize,resolveTestPlan,verifyExecution].some(f=>typeof f!=='function')||!store)throw Error('qa_dependencies_required');
 return {
  async collect(principal,{scope,jobId,testPlanId}={}){
   if(![jobId,testPlanId].every(x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x)))throw Error('invalid_qa_request');
   const lease=await authorize(principal,scope);
   const plan=await resolveTestPlan(lease,testPlanId);
   if(!plan||plan.projectKey!==lease.projectKey||plan.taskId!==lease.taskId||typeof plan.command!=='string')throw Error('qa_plan_unverified');
   const evidence=await verifyExecution({lease,jobId,plan});
   if(evidence?.verified!==true||evidence.job?.id!==lease.dispatchId+'_'+jobId||evidence.command!==plan.command||evidence.startedCommit!==plan.commit||evidence.finishedCommit!==plan.commit||evidence.startedClean!==true||evidence.finishedClean!==true||evidence.exclusiveExecution!==true)throw Error('qa_execution_unverified');
   await authorize(principal,scope);
   return store.save(buildTeamTestReceipt({scope:lease,commit:plan.commit,command:plan.command,job:evidence.job,verifiedCommit:evidence.finishedCommit,verifiedCleanTree:evidence.finishedClean}));
  }
 };
}
