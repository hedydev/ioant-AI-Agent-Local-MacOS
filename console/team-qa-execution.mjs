import {executeProjectShell} from '../integrations/chatgpt-openclaw/shell-execution.mjs';
export function createTeamQAExecution({authorize,guard,inspectWorkspace,resolveTestPlan,resolveEnforcement,recordEvidence,runShell=executeProjectShell}={}){
 if([authorize,guard?.withWriteLease,guard?.assertExclusive,inspectWorkspace,resolveTestPlan,resolveEnforcement,recordEvidence,runShell].some(f=>typeof f!=='function'))throw Error('qa_execution_dependencies_required');
 return async function execute(principal,{scope,jobId,testPlanId,signal}={}){
  if(![jobId,testPlanId].every(x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x)))throw Error('invalid_qa_execution');
  const lease=await authorize(principal,scope);
  return guard.withWriteLease(lease,async()=>{
   const current=await authorize(principal,scope),plan=await resolveTestPlan(current,testPlanId);
   if(!plan||plan.projectKey!==current.projectKey||plan.taskId!==current.taskId||typeof plan.command!=='string'||!/^[a-f0-9]{40,64}$/.test(plan.commit??''))throw Error('qa_plan_unverified');
   const before=await inspectWorkspace(current);
   if(before?.verified!==true||before.commit!==plan.commit||before.clean!==true||!await guard.assertExclusive(current))throw Error('qa_workspace_unverified');
   const result=await runShell({command:plan.command,cwd:current.path,timeout_seconds:plan.timeoutSeconds??300},{projectRoot:current.path,enforcement:await resolveEnforcement(current),signal});
   if(result.processGroupAbsent!==true)throw Error('qa_execution_unsettled');
   const after=await inspectWorkspace(current);
   if(after?.verified!==true||after.commit!==plan.commit||after.clean!==true||!await guard.assertExclusive(current))throw Error('qa_workspace_changed');
   await authorize(principal,scope);
   const job={id:current.dispatchId+'_'+jobId,projectKey:current.projectKey,state:result.ok?'succeeded':'failed',finishedAt:Date.now(),result};
   const evidence={verified:true,job,command:plan.command,startedCommit:before.commit,finishedCommit:after.commit,startedClean:true,finishedClean:true,exclusiveExecution:true};
   await recordEvidence({lease:current,plan,evidence});
   return evidence;
  });
 };
}
