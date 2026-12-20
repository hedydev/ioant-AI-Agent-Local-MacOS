import {executionCommand,GIT_ARGS} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
import {teamPhaseBranchName} from './team-phase-branch.mjs';
import {isDeliveryCommit} from './team-delivery-evidence.mjs';

// Read only. A configured target resolver supplies an operator-enrolled
// repository; no path, Git ref or arbitrary command is accepted from a model.
export function createDeliveryGitEvidence({resolveTarget,run=executionCommand}){
 if(typeof resolveTarget!=='function'||typeof run!=='function')throw Error('delivery_git_adapter_required');
 return async function inspectImplementation(scope,reviews){
  const t=await resolveTarget(scope.projectKey,scope.targetId);
  if(t?.verified!==true||t.projectKey!==scope.projectKey||t.targetId!==scope.targetId||t.baseCommit!==scope.baseCommit||
     !isDeliveryCommit(scope.baseCommit)||!Array.isArray(reviews)||!reviews.length||reviews.some(r=>!isDeliveryCommit(r.commit))||
     new Set(reviews.map(r=>r.reviewId)).size!==reviews.length)return null;
  const git=async args=>{
   const r=await run('/usr/bin/git',[...GIT_ARGS,...args],{cwd:t.path,timeout:10000,limit:4096});
   if(r.processGroupAbsent!==true||r.truncated===true||r.timedOut===true||!r.ok)throw Error('delivery_git_unverified');
   return r.stdout.trim();
  };
  const ref='refs/heads/'+teamPhaseBranchName(scope.projectKey,scope);
  const commit=await git(['rev-parse','--verify',ref+'^{commit}']);
  if(!isDeliveryCommit(commit)||commit===scope.baseCommit)return null;
  for(const revision of new Set([scope.baseCommit,...reviews.map(r=>r.commit)]))
   try{await git(['merge-base','--is-ancestor',revision,commit]);}catch{return null;}
  const current=await resolveTarget(scope.projectKey,scope.targetId);
  if(current?.verified!==true||current.path!==t.path||current.targetId!==t.targetId||
     current.projectKey!==t.projectKey||current.baseCommit!==t.baseCommit||
     await git(['rev-parse','--verify',ref+'^{commit}'])!==commit)return null;
  return {verified:true,operationId:scope.operationId,projectKey:scope.projectKey,targetId:scope.targetId,baseCommit:scope.baseCommit,commit,
   includedReviewIds:reviews.map(r=>r.reviewId)};
 };
}
