import {readFileSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
export async function createTeamConfiguration(){
 const root=process.env.OPENCLAW_TEAM_ALPHA_ROOT,catalog=process.env.OPENCLAW_TEAM_PROJECT_CATALOG;
 if(!isAbsolute(root??'')||!isAbsolute(catalog??''))throw Error('alpha_root_and_catalog_required');
 const raw=JSON.parse(readFileSync(catalog,'utf8'));
 if(!Array.isArray(raw.projects))throw Error('invalid_project_catalog');
 const projects=new Map(raw.projects.map(p=>[p.projectKey,p]));
 const allowed=p=>projects.has(p);
 const denied=async()=>{throw Error('alpha_execution_disabled');};
 return {dataRoot:join(root,'team-data'),workspaceRoot:join(root,'team-workspaces'),providers:new Map(),
  authorizeTalent:async principal=>principal?.kind==='local-console',
  authorizeOperator:async(principal,{projectKey,action})=>principal?.kind==='local-console'&&allowed(projectKey)&&!['start','tick','bindMember','reconcile','reconcileResponse','reconcileMessageResponse'].includes(action),
  adapters:{policy:async p=>({authorized:allowed(p),paused:true,requireV1Readiness:true,requireOnboarding:true}),resolveSession:async()=>null,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:async()=>false,buildContext:denied,health:async()=>[],verifyTaskEvidence:async()=>false,withSettlementLock:denied,verifyAcceptance:async()=>false,revokeTaskAccess:async()=>false},
  initialProjects:[...projects.values()]
 };
}

