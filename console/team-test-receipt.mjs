import {createHash} from 'node:crypto';
export function buildTeamTestReceipt({scope,commit,command,job,verifiedCommit,verifiedCleanTree}={}){
 if(!scope||![scope.projectKey,scope.taskId,scope.dispatchId,scope.memberId].every(x=>typeof x==='string'&&x.length>0)||!Number.isSafeInteger(scope.generation)||scope.generation<1||!/^[a-f0-9]{40,64}$/.test(commit??'')||typeof command!=='string'||!command.trim()||command.length>65536)throw Error('invalid_test_receipt');
 if(job?.projectKey!==scope.projectKey||typeof job.id!=='string'||!job.id.startsWith(scope.dispatchId+'_')||!['succeeded','failed'].includes(job.state)||job.result?.processGroupAbsent!==true||!Number.isInteger(job.result.exitCode)||verifiedCommit!==commit||verifiedCleanTree!==true)throw Error('test_execution_unverified');
 const result={projectKey:scope.projectKey,taskId:scope.taskId,dispatchId:scope.dispatchId,memberId:scope.memberId,generation:scope.generation,commit,jobId:job.id,commandDigest:createHash('sha256').update(command).digest('hex'),decision:job.state==='succeeded'&&job.result.ok===true&&job.result.exitCode===0?'passed':'failed',exitCode:job.result.exitCode,finishedAt:job.finishedAt};
 return {...result,digest:createHash('sha256').update(JSON.stringify(result)).digest('hex')};
}
