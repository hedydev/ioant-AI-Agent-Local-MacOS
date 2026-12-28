import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const key=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const person=m=>({id:m.id,generation:m.generation,name:m.name,role:m.role});
const openTasks=tasks=>tasks.filter(t=>!['completed','cancelled'].includes(t.state));
export function openRoleMerge(file){
 const db=new DatabaseSync(file);db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_role_merge(project TEXT NOT NULL,id TEXT NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(project,id)); CREATE UNIQUE INDEX IF NOT EXISTS role_merge_one_active ON team_role_merge(project) WHERE state='prepared'");
 const read=(p,id)=>{const r=db.prepare('SELECT state,data FROM team_role_merge WHERE project=? AND id=?').get(p,id);return r?{...JSON.parse(r.data),state:r.state}:null;};
 return {read,latest(p){const r=db.prepare('SELECT id FROM team_role_merge WHERE project=? ORDER BY rowid DESC LIMIT 1').get(p);return r?read(p,r.id):null;},active(p){const r=db.prepare("SELECT id FROM team_role_merge WHERE project=? AND state='prepared'").get(p);return r?read(p,r.id):null;},
  create(plan){db.prepare("INSERT INTO team_role_merge VALUES (?,?,'prepared',?)").run(plan.project,plan.id,JSON.stringify(plan));return read(plan.project,plan.id);},
  finish(p,id){db.prepare("UPDATE team_role_merge SET state='completed' WHERE project=? AND id=? AND state='prepared'").run(p,id);return read(p,id);},
  cancel(p,id){db.prepare("UPDATE team_role_merge SET state='cancelled' WHERE project=? AND id=? AND state='prepared'").run(p,id);return read(p,id);},close(){db.close();}
 };
}
export function createTeamRoleMerge({store,members,tasks,documents,chat,policy,allowNew,ready,localBlockers,verifyRevoked,retireBatch,readRetirementReceipt}){
 const busy=new Set();
 async function authorize(p){if(!key(p))throw Error('invalid_project');const r=await policy(p);if(r?.authorized!==true||r.allowRoleMerge!==true)throw Error('role_merge_disabled');return r;}
 function choice(p,{keepId,sourceIds}={}){
  if(!key(keepId)||!Array.isArray(sourceIds)||sourceIds.length<1||sourceIds.length>10||new Set(sourceIds).size!==sourceIds.length||sourceIds.some(k=>!key(k)||k===keepId))throw Error('invalid_role_merge_selection');
  const keep=members.get(p,keepId),sources=[...sourceIds].sort().map(id=>members.get(p,id)),lead=members.list(p).find(m=>m.role==='lead'&&m.state!=='retired');
  if(!keep.session_key||keep.role==='lead'||!['idle','working','waiting'].includes(keep.state)||!lead?.session_key||!['idle','working','waiting'].includes(lead.state)||sources.some(m=>m.role!==keep.role||m.state==='retired'))throw Error('role_merge_scope_changed');
  return {keep:person(keep),lead:person(lead),sources:sources.map(person)};
 }
 function affected(p,people){const sources=new Set(people.sources.map(m=>m.id));return openTasks(tasks.list(p)).filter(t=>sources.has(t.memberId)||sources.has(t.hierarchicalPlan?.memberId)).map(t=>({id:t.id,revision:t.revision,title:t.title,state:t.state})).sort((a,b)=>a.id.localeCompare(b.id));}
 const selection=(p,o)=>choice(p,{keepId:o.keep.id,sourceIds:o.sources.map(m=>m.id)});
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function exact(p,o){if(!same(selection(p,o),{keep:o.keep,lead:o.lead,sources:o.sources}))throw Error('role_merge_scope_changed');}
 function body(o,recipient){
  const accept=recipient==='keep'?'BR-MERGE-ACK':'BR-MERGE-LEAD';
  return '## 岗位合并交接（仅核对，不授权执行）\n项目：'+o.project+'；合并：'+o.sources.map(m=>m.name.slice(0,40)).join('、')+' → '+o.keep.name+'。\n交接摘要：'+o.summary+'\n项目 docs：'+o.documents.join('、')+'（Git '+o.commit+'）。\n关联待处理任务：'+(o.tasks.slice(0,10).map(t=>t.id+' / r'+t.revision).join('、')||'无')+(o.tasks.length>10?' 等共 '+o.tasks.length+' 项，详见交接文档':'')+'。\n'+(recipient==='keep'?'请只在实际收到且理解交接资料和待接工作时签收；未核实则说明缺项。':'请核对原员工工作已完成或重新分工，核实交接资料，不要重复派工。仅在可以确认时签收；有未完成事项请说明。')+'\n确认时仅回复：'+accept+' '+o.id+' '+o.packageDigest;
 }
 async function receipt(p,o,k){const m=o[k],msgId=o.messageIds[k];const r=(await chat.list(p,{memberId:m.id,expectedGeneration:m.generation})).messages.find(x=>x.id===msgId);
  const expected=(k==='keep'?'BR-MERGE-ACK':'BR-MERGE-LEAD')+' '+o.id+' '+o.packageDigest;
  return {state:r?.state??'not_started',verified:r?.state==='complete'&&r.replySource?.adapter==='chatdock'&&r.memberId===m.id&&r.generation===m.generation&&r.body===body(o,k)&&r.reply?.trim()===expected};
 }
 async function inspect(p,o){if(!o)return null;if(o.state!=='prepared')return o;if(readRetirementReceipt(p,o.id)===o.packageDigest)return store.finish(p,o.id);
  try{exact(p,o);}catch{return {...o,receipts:{keep:{state:'scope_changed',verified:false},lead:{state:'scope_changed',verified:false}},blockers:[{reason:'scope_changed'}],readyToCheckRetirement:false,retirementVerificationAvailable:false};}
  const [keep,lead]=await Promise.all(['keep','lead'].map(k=>receipt(p,o,k)));
  const blockers=localBlockers(p,o);const policyRow=await authorize(p);const revocationEnabled=policyRow.allowRoleMergeRetirement===true&&typeof verifyRevoked==='function';
  return {...o,receipts:{keep,lead},blockers,retirementVerificationAvailable:revocationEnabled,readyToCheckRetirement:keep.verified&&lead.verified&&!blockers.length&&revocationEnabled};
 }
 async function preview(p,input){
  await authorize(p);const people=choice(p,input),d=await documents.list(p);if(d.state!=='ready'||!d.commit)throw Error('role_merge_project_docs_required');
  const selectedTasks=affected(p,people),snap={...people,tasks:selectedTasks,commit:d.commit};return {...snap,previewDigest:digest(snap),documents:d.documents.map(x=>x.path).filter(x=>x.startsWith('docs/'))};
 }
 return {
  preview,async status(p){await authorize(p);return inspect(p,store.active(p)??store.latest(p));},
  async prepare(p,{keepId,sourceIds,previewDigest,summary,documents:paths,confirm}={}){
   if(confirm!==true||!allowNew(p)||typeof summary!=='string'||!summary.trim()||summary.length>600||summary.includes('\0')||!Array.isArray(paths)||!paths.length||paths.length>4||new Set(paths).size!==paths.length)throw Error('invalid_role_merge_package');
   if(store.active(p))throw Error('role_merge_already_prepared');
   const current=await preview(p,{keepId,sourceIds});if(current.previewDigest!==previewDigest||paths.some(x=>!current.documents.includes(x)))throw Error('role_merge_preview_changed');
   if(!await ready(p,current.keep)||!await ready(p,current.lead)||!allowNew(p))throw Error('role_merge_recipient_not_ready');
   const id=randomUUID(),o={project:p,id,keep:current.keep,lead:current.lead,sources:current.sources,tasks:current.tasks,commit:current.commit,summary:summary.trim(),documents:[...paths].sort(),messageIds:{keep:randomUUID(),lead:randomUUID()}};
   o.packageDigest=digest(o);if(['keep','lead'].some(k=>body(o,k).length>4000))throw Error('role_merge_package_too_long');exact(p,o);return store.create(o);
  },
  async send(p,{id,packageDigest,recipient,confirm}={}){
   await authorize(p);const o=store.read(p,id);if(!o||o.state!=='prepared'||packageDigest!==o.packageDigest||!['keep','lead'].includes(recipient)||confirm!==true||!allowNew(p))throw Error('role_merge_send_denied');
   if(busy.has(p))throw Error('role_merge_busy');busy.add(p);try{
   exact(p,o);const m=o[recipient],prior=await receipt(p,o,recipient);
   if(prior.state!=='not_started')return inspect(p,o);
   if(recipient==='lead'&&!(await receipt(p,o,'keep')).verified)throw Error('role_merge_retained_receipt_required');
   if(!await ready(p,m)||!allowNew(p))throw Error('role_merge_recipient_not_ready');
   await chat.send(p,{memberId:m.id,expectedGeneration:m.generation,messageId:o.messageIds[recipient],body:body(o,recipient)});
   return await inspect(p,o);
   }finally{busy.delete(p);}
  },
  async finalize(p,{id,packageDigest,confirm}={}){
   const cfg=await authorize(p),o=store.read(p,id);if(!o||o.packageDigest!==packageDigest||confirm!==true||!allowNew(p))throw Error('role_merge_finalize_denied');
   if(o.state==='completed')return o;if(o.state!=='prepared'||cfg.allowRoleMergeRetirement!==true||typeof verifyRevoked!=='function')throw Error('role_merge_retirement_verifier_required');
   if(busy.has(p))throw Error('role_merge_busy');busy.add(p);
   try{
    if(readRetirementReceipt(p,id)===packageDigest)return store.finish(p,id);
    const view=await inspect(p,o);if(!view.readyToCheckRetirement)throw Error('role_merge_pending_receipt_or_work');
    const proof=[];for(const source of o.sources){const m=members.get(p,source.id);if(!await verifyRevoked(p,m,o.id))throw Error('role_merge_old_access_not_verified');proof.push({...source,oldAccessRevoked:true});}
    if((await authorize(p)).allowRoleMergeRetirement!==true)throw Error('role_merge_work_changed');
    exact(p,o);if(localBlockers(p,o).length||!allowNew(p))throw Error('role_merge_work_changed');
    // Only the server-side verifier and exact user-selected package can retire
    // a batch. No client flag can authorise revocation.
    retireBatch(p,{operationId:id,packageDigest,keep:o.keep,sources:proof});return store.finish(p,id);
   }finally{busy.delete(p);}
  },
  async cancel(p,{id,packageDigest,confirm}={}){
   await authorize(p);const o=store.read(p,id);if(!o||o.state!=='prepared'||o.packageDigest!==packageDigest||confirm!==true)throw Error('role_merge_cancel_denied');
   if(busy.has(p))throw Error('role_merge_busy');busy.add(p);try{
   const states=await Promise.all(['keep','lead'].map(k=>receipt(p,o,k)));
   if(states.some(x=>['queued','sending','uncertain'].includes(x.state)))throw Error('role_merge_reconcile_first');
   return store.cancel(p,id);
   }finally{busy.delete(p);}
  }
 };
}
