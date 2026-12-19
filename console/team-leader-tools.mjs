import {productProgress} from './team-product-progress.mjs';
// Identity is derived from authenticated transport, never tool arguments.
export function createTeamLeaderTools({members,requests,reports,tasks,inspectCheckpoint,resolveIdentity,authorizeProject}){
 const catalog=()=>[
 ...(inspectCheckpoint?[{name:'openclaw_team_task_checkpoint',description:'Inspect work evidence only at a completion report, handoff gate or blocker. Never sends a follow-up.',inputSchema:{type:'object',additionalProperties:false,required:['id','expectedRevision','reason'],properties:{id:{type:'string'},expectedRevision:{type:'integer'},reason:{enum:['employee_reported_done','handoff_gate','blocker']},priorCommit:{type:'string'}}}}]:[]),
 ...(reports&&tasks?[{name:'openclaw_team_product_delivery_status',description:'Read approved task progress, evidence identifiers and current report revision.',inputSchema:{type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string'}}}}]:[]),
 ...(reports&&tasks?[{name:'openclaw_team_submit_product_report',description:'Submit delivery summary after all approved tasks have completed with evidence.',inputSchema:{type:'object',additionalProperties:false,required:['id','summary','expectedRevision'],properties:{id:{type:'string'},summary:{type:'string'},expectedRevision:{type:'integer'}}}}]:[]),
 {name:'openclaw_team_product_requests',description:'Read product requests for your project as Leader.',inputSchema:{type:'object',additionalProperties:false,properties:{}}},
 {name:'openclaw_team_propose_plan',description:'Submit a product proposal for approval; does not execute tasks.',inputSchema:{type:'object',additionalProperties:false,required:['id','expectedRevision','proposal','plans'],properties:{id:{type:'string'},expectedRevision:{type:'integer'},proposal:{type:'string'},plans:{type:'array',minItems:1,maxItems:30,items:{type:'object',additionalProperties:false,required:['title','requirements','acceptance'],properties:{title:{type:'string'},requirements:{type:'string'},acceptance:{type:'array',items:{type:'string'}},dependsOn:{type:'array',items:{type:'integer'}},priority:{type:'integer'},requiredRole:{type:'string'}}}}}}}
 ];
 return {catalog,async call(name,args,principal){
  const identity=await resolveIdentity(principal);
  if(identity?.verified!==true||!identity.sessionKey||await authorizeProject(identity.projectKey)!==true)throw Error('leader_access_denied');
  const m=members.get(identity.projectKey,identity.memberId);
  if(m.role!=='lead'||m.generation!==identity.generation||m.session_key!==identity.sessionKey||!['idle','working'].includes(m.state))throw Error('leader_access_denied');
  if(!args||typeof args!=='object'||Array.isArray(args))throw Error('invalid_leader_arguments');
  if(name==='openclaw_team_task_checkpoint'&&inspectCheckpoint&&Object.keys(args).every(k=>['id','expectedRevision','reason','priorCommit'].includes(k)))
   return inspectCheckpoint(identity.projectKey,args);
  if(name==='openclaw_team_product_requests'&&Object.keys(args).length===0)return requests.list(identity.projectKey);
  if(name==='openclaw_team_propose_plan'&&Object.keys(args).length===4&&Object.keys(args).every(k=>['id','expectedRevision','proposal','plans'].includes(k))&&typeof args.id==='string'&&Array.isArray(args.plans)&&args.plans.length)return requests.propose(identity.projectKey,args.id,args);
  if(name==='openclaw_team_product_delivery_status'&&reports&&tasks&&Object.keys(args).length===1&&typeof args.id==='string'){
   const request=requests.get(identity.projectKey,args.id);if(!request)throw Error('product_request_not_found');
   return {progress:productProgress(request,tasks.list(identity.projectKey)),report:reports.get(identity.projectKey,request.id,request.revision)};
  }
  if(name==='openclaw_team_submit_product_report'&&reports&&tasks&&Object.keys(args).length===3&&Object.keys(args).every(k=>['id','summary','expectedRevision'].includes(k))){
   const request=requests.get(identity.projectKey,args.id);if(!request)throw Error('product_request_not_found');
   return reports.submit(identity.projectKey,request,tasks.list(identity.projectKey),args);
  }
  throw Error('invalid_leader_arguments');
 }};
}
