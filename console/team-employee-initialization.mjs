// The transport is provided by a trusted adapter. Browser pages, display
// titles, model text and caller arguments are not proof of acknowledgement.
export function createTeamEmployeeInitialization({members,execution,receipts,verifyBinding,createPacket,transport}={}){
 if(!members||!execution||!receipts||typeof verifyBinding!=='function'||typeof createPacket!=='function'||
  typeof transport?.send!=='function'||typeof transport?.inspect!=='function')throw Error('employee_initialization_dependencies_required');
 const result=(lane,phase,ready=false)=>({executionId:lane?.id??null,phase,ready});
 async function pin(projectKey,memberId,generation){
  const m=members.get(projectKey,memberId);
  if(m?.state!=='idle'||m.generation!==generation||!m.session_key||m.task_id!==null)throw Error('employee_initialization_binding_invalid');
  const s={projectKey,memberId,generation,sessionKey:m.session_key};
  if(await verifyBinding(s)!==true)throw Error('employee_initialization_identity_unverified');
  const latest=members.get(projectKey,memberId);
  if(latest.generation!==generation||latest.session_key!==s.sessionKey||latest.state!=='idle'||latest.task_id!==null)
   throw Error('employee_initialization_context_changed');
  return s;
 }
 async function current(projectKey,memberId,generation){
  const s=await pin(projectKey,memberId,generation);
  const packet=await createPacket(s);
  const {employee,digest}=packet;
  if(!/^[a-f0-9]{64}$/.test(digest??'')||employee?.projectKey!==projectKey||employee.memberId!==memberId||
   employee.generation!==generation)throw Error('employee_initialization_packet_invalid');
  return {s,packet,digest,workKey:'onboard:'+digest};
 }
 const descriptor=(s,lane,digest)=>({...s,operationId:lane.id,digest});
 function latest(c){
  const {s,workKey}=c;let lane=execution.find(s.projectKey,s.memberId,s.generation,workKey);
  // Every successor has a distinct immutable operation ID. The original
  // semantic packet digest and old proof are preserved; no retry by guessing.
  for(let i=0;lane&&i<16;i++){
   const next=execution.find(s.projectKey,s.memberId,s.generation,workKey+':retry:'+lane.id);
   if(!next)return lane;
   lane=next;
  }
  if(lane)throw Error('onboarding_retry_limit');
  return lane;
 }
 async function verifyAndSettle({s,packet,digest},lane){
  let proof;
  try{proof=await transport.inspect(descriptor(s,lane,digest));}catch{return result(lane,'reconciliation_required');}
  if(proof?.verified!==true||proof.completed!==true||proof.acknowledged!==true||
   proof.operationId!==lane.id||proof.digest!==digest||
   !Object.entries(s).every(([key,value])=>proof[key]===value))return result(lane,'reconciliation_required');
  const now=await current(s.projectKey,s.memberId,s.generation);
  if(now.s.sessionKey!==s.sessionKey||now.digest!==digest)throw Error('employee_initialization_context_changed');
  receipts.acknowledge(packet.employee,digest,proof.persona);
  const live=execution.get(s.projectKey,lane.id);
  if(live?.state!=='settled')execution.transition(s.projectKey,lane.id,{generation:s.generation,expectedState:live?.state,state:'settled',verified:true});
  return {...result(lane,'ready',true),...(proof.verifiedInstant?{verifiedInstant:true,actualModel:proof.actualModel??null}:{})};
 }
 async function sendReserved(c,lane){
  const {s,packet,digest}=c,{projectKey,memberId,generation}=s;
  if(lane?.state!=='reserved')return result(lane,'reconciliation_required');
  const now=await current(projectKey,memberId,generation);
  if(now.digest!==digest||now.s.sessionKey!==s.sessionKey||latest(now)?.id!==lane.id)throw Error('employee_initialization_context_changed');
  receipts.issue(packet.employee,digest);
  execution.transition(projectKey,lane.id,{generation,expectedState:'reserved',state:'running',verified:true});
  try{await transport.send({...descriptor(s,lane,digest),packet});}
  catch{
   const live=execution.get(projectKey,lane.id);
   if(live?.state==='running')execution.transition(projectKey,lane.id,{generation,expectedState:'running',state:'uncertain'});
   return result(lane,'reconciliation_required');
  }
  return verifyAndSettle(c,lane);
 }
 const operations=new Map();
 const methods={
  async start(projectKey,{memberId,generation}){
   const c=await current(projectKey,memberId,generation),{s,packet,digest,workKey}=c;
   const known=latest(c);
   if(known?.state==='settled'&&receipts.ready(projectKey,memberId,generation,packet.employee.profileRevision))return result(known,'ready',true);
   if(known&&known.state!=='reserved')return result(known,'reconciliation_required');
   if(!known&&receipts.get(projectKey,memberId,generation)?.digest===digest&&
      receipts.ready(projectKey,memberId,generation,packet.employee.profileRevision))return result(null,'ready',true);
   const lane=known??execution.reserve({projectKey,memberId,generation,kind:'instruction',workKey});
   return sendReserved(c,lane);
  },
  async retryUnsubmitted(projectKey,{memberId,generation,expectedOperationId}){
   const c=await current(projectKey,memberId,generation),lane=latest(c);
   if(!lane||lane.id!==expectedOperationId||!['running','uncertain'].includes(lane.state)||typeof transport.inspectNotSubmitted!=='function')throw Error('onboarding_retry_stale');
   const proof=await transport.inspectNotSubmitted({...descriptor(c.s,lane,c.digest),packet:c.packet});
   if(proof!==true)throw Error('onboarding_retry_not_verified');
   const now=await current(projectKey,memberId,generation);
   if(now.digest!==c.digest||now.s.sessionKey!==c.s.sessionKey||latest(now)?.id!==lane.id||receipts.ready(projectKey,memberId,generation,c.packet.employee.profileRevision))throw Error('employee_initialization_context_changed');
   const next=execution.retryOnboarding({projectKey,memberId,generation,workKey:c.workKey,previousId:lane.id,verified:true});
   return sendReserved(now,next);
  },
  async reconcile(projectKey,{memberId,generation,recoverUnsubmitted=false}){
   // Ordinary transport can inspect its immutable job receipt without activating
   // the browser. An incomplete/no-submit receipt is not a reason to perform
   // repeated interactive account verification on every polling tick.
   if(!recoverUnsubmitted&&typeof transport.peekAcknowledgement==='function'){
    const m=members.get(projectKey,memberId),pending=execution.active(projectKey,memberId);
    const digest=pending?.work_key.match(/^onboard:([a-f0-9]{64})(?::retry:[a-f0-9-]{36})?$/)?.[1];
    if(m?.state==='idle'&&m.generation===generation&&m.session_key&&m.task_id===null&&pending?.generation===generation&&pending.kind==='instruction'&&['running','uncertain'].includes(pending.state)&&digest){
     const s={projectKey,memberId,generation,sessionKey:m.session_key};
     if(await transport.peekAcknowledgement(descriptor(s,pending,digest))===false)return result(pending,'reconciliation_required');
    }
   }
   const c=await current(projectKey,memberId,generation);
   const lane=latest(c);
   if(!lane)throw Error('employee_initialization_receipt_missing');
   if(lane.state==='settled'&&receipts.ready(projectKey,memberId,generation,c.packet.employee.profileRevision))return result(lane,'ready',true);
   if(!['running','uncertain'].includes(lane.state))throw Error('employee_initialization_not_reconcilable');
   const observed=await verifyAndSettle(c,lane);
   if(observed.ready||!recoverUnsubmitted||typeof transport.recoverUnsubmitted!=='function')return observed;
   const now=await current(projectKey,memberId,generation);
   const live=execution.get(projectKey,lane.id);
   if(now.digest!==c.digest||now.s.sessionKey!==c.s.sessionKey||!['running','uncertain'].includes(live?.state))
    throw Error('employee_initialization_context_changed');
   if(await transport.recoverUnsubmitted({...descriptor(now.s,live,now.digest),packet:now.packet})!==true)return observed;
   return verifyAndSettle(now,live);
  }
 };
 // Foreground explicit recovery waits for an existing operation. Read-only
 // continuation polling never queues behind it or contends for the same tab.
 function run(name,projectKey,args){
  const key=JSON.stringify([projectKey,args.memberId,args.generation]);
  const prior=operations.get(key);
  if(prior&&name==='reconcile'&&!args.recoverUnsubmitted)return Promise.resolve(result(execution.active(projectKey,args.memberId),'reconciliation_required'));
  const next=(prior?prior.catch(()=>{}):Promise.resolve()).then(()=>methods[name](projectKey,args));
  operations.set(key,next);
  return next.finally(()=>{if(operations.get(key)===next)operations.delete(key);});
 }
 return {start:(p,a)=>run('start',p,a),retryUnsubmitted:(p,a)=>run('retryUnsubmitted',p,a),reconcile:(p,a)=>run('reconcile',p,a)};
}
