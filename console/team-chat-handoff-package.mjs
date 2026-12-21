import {createHash} from 'node:crypto';
const sha=x=>typeof x==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(x);
const branch=x=>typeof x==='string'&&/^[a-zA-Z0-9_./-]{1,128}$/.test(x)&&!x.includes('..');
const ref=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const checkpointStates=new Set(['uncommitted_changes','no_committed_change','tests_failed','changes_requested','tests_missing','task_blocked','ready_for_review','ready_for_acceptance']);
const boundText=s=>String(s??'').replace(/[\p{Cc}\p{Cf}]/gu,' ').trim().slice(0,200);
export function assembleChatHandoff({card,task,workspace,checkpoint}){
 if(!card||!Array.isArray(card.findings)||!Array.isArray(card.blockers)||!ref(card.projectKey)||!ref(card.memberId)||
  !Number.isSafeInteger(card.generation)||card.generation<1||!/^[a-f0-9]{64}$/.test(card.digest))
  throw Error('chat_recovery_snapshot_changed');
 const pinnedTask=task&&task.projectKey===card.projectKey&&task.id===card.currentTask?.id&&
  ref(task.id)&&Number.isSafeInteger(task.revision)&&task.revision>0&&task.state===card.currentTask.state?{
   id:task.id,revision:task.revision,title:boundText(task.title),state:task.state,
   acceptanceEvidenceId:task.state==='completed'&&ref(task.evidenceId)?task.evidenceId:null
  }:null;
 const scopeMatch=pinnedTask&&checkpoint?.taskId===pinnedTask.id&&checkpoint.taskRevision===pinnedTask.revision&&
  checkpoint.taskState===pinnedTask.state&&checkpoint.memberId===card.memberId&&checkpoint.generation===card.generation;
 const exactWorktree=scopeMatch&&ref(checkpoint.dispatchId)&&checkpointStates.has(checkpoint.state)&&
  workspace?.project_key===card.projectKey&&workspace.task_id===pinnedTask.id&&workspace.member_id===card.memberId&&
  workspace.generation===card.generation&&workspace.dispatch_id===checkpoint.dispatchId&&workspace.state==='active'&&branch(workspace.branch)&&
  sha(checkpoint.commit)&&sha(checkpoint.baseCommit)&&workspace.base_commit===checkpoint.baseCommit&&typeof checkpoint.clean==='boolean';
 const code=exactWorktree?{state:'verified',branch:workspace.branch,baseCommit:checkpoint.baseCommit,commit:checkpoint.commit,
   clean:checkpoint.clean,checkState:checkpoint.state,
   test:['passed','failed'].includes(checkpoint.test)&&ref(checkpoint.testEvidenceId)?checkpoint.test:'unverified',
   testEvidenceId:['passed','failed'].includes(checkpoint.test)&&ref(checkpoint.testEvidenceId)?checkpoint.testEvidenceId:null
  }:{state:pinnedTask?'unverified':'not_applicable'};
 const blockers=[...card.blockers];
 if(card.currentTask&&!pinnedTask)blockers.push('task_snapshot_changed');
 if(pinnedTask&&code.state!=='verified'&&!pinnedTask.acceptanceEvidenceId)blockers.push('code_or_acceptance_unverified');
 if(code.state==='verified'&&!code.clean)blockers.push('uncommitted_changes');
 const status=card.reviewedAt&&blockers.length===0?'reviewed_copy_ready':'internal_draft';
 const data={schema:1,projectKey:card.projectKey,memberId:card.memberId,generation:card.generation,incidentDigest:card.digest,
  status,reviewedAt:card.reviewedAt??null,task:pinnedTask,code,blockers:[...new Set(blockers)],
  lastConfirmedAt:card.lastConfirmedAt??null,
  receipts:card.findings.map(({code,reference,source,at})=>({code,reference,source,at})),bindingChanged:false,dispatched:false};
 return {...data,digest:createHash('sha256').update(JSON.stringify(data)).digest('hex')};
}
