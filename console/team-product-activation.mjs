// Only materialize the exact persisted approved plan. Retry is safe after a crash.
export function activateApprovedProductRequest({requests,tasks,projectKey,requestId,expectedRevision}){
 const request=requests.get(projectKey,requestId);
 if(!request||request.state!=='approved'||request.revision!==expectedRevision)throw Error('approved_request_required');
 if(!request.task_plan)throw Error('approved_task_plan_required');
 return tasks.createApprovedBatch(projectKey,{requestId,approvedRevision:request.revision,plans:JSON.parse(request.task_plan)});
}
