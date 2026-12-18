import {join} from 'node:path';
import {mkdirSync} from 'node:fs';
import {openTeamQAPlans} from './team-qa-plans.mjs';
import {openTeamQAEvidenceStore} from './team-qa-evidence-store.mjs';
import {openTeamTestStore} from './team-test-store.mjs';
import {createTeamQAExecution} from './team-qa-execution.mjs';
import {createTeamQAService} from './team-qa-service.mjs';
export function openTeamQARuntime({dataRoot,authorize,authorizeOperator,guard,inspectWorkspace,resolveEnforcement,runShell}={}){
 if(typeof dataRoot!=='string'||!dataRoot||typeof authorizeOperator!=='function')throw Error('qa_runtime_dependencies_required');
 mkdirSync(dataRoot,{recursive:true,mode:0o700});
 const plans=openTeamQAPlans(join(dataRoot,'qa-plans.sqlite'));
 const evidence=openTeamQAEvidenceStore(join(dataRoot,'qa-evidence.sqlite'));
 const receipts=openTeamTestStore(join(dataRoot,'qa-receipts.sqlite'));
 const resolveTestPlan=(lease,id)=>plans.resolve(lease,id);
 const execute=createTeamQAExecution({authorize,guard,inspectWorkspace,resolveTestPlan,resolveEnforcement,runShell,recordEvidence:r=>evidence.record(r)});
 const service=createTeamQAService({authorize,resolveTestPlan,verifyExecution:r=>evidence.verify(r),store:receipts});
 return {
  async registerPlan(principal,plan){if(await authorizeOperator(principal,plan?.projectKey,'qa_register_plan')!==true)throw Error('qa_operator_denied');return plans.register(plan);},
  execute,
  collect:service.collect,
  close(){receipts.close();evidence.close();plans.close();}
 };
}
