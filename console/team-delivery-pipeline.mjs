import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {planKey} from './team-plan-tree.mjs';
import {isDeliveryCommit,readDeliveryEvidence} from './team-delivery-evidence.mjs';

const exact=(projectKey,x)=>{
 if(!planKey(projectKey)||!planKey(x?.id)||!planKey(x.phaseId)||!planKey(x.targetId)||
    ![x.requestRevision,x.version].every(n=>Number.isSafeInteger(n)&&n>0)||!isDeliveryCommit(x.baseCommit))
  throw Error('delivery_scope_invalid');
 return {projectKey,id:x.id,requestRevision:x.requestRevision,version:x.version,phaseId:x.phaseId,
  targetId:x.targetId,baseCommit:x.baseCommit};
};
const equal=(a,b)=>Object.keys(b).every(k=>a[k]===b[k]);

// Trusted executor accepts a stable operationId. Only inspect may ever run again
// after an ambiguous start; never replay start or trust its return as evidence.
export function openTeamDeliveryPipeline(file,{authorize,start,inspect,clock=Date.now}){
 if([authorize,start,inspect,clock].some(f=>typeof f!=='function'))throw Error('delivery_adapter_required');
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_delivery(project TEXT NOT NULL,id TEXT NOT NULL,revision INTEGER NOT NULL,data TEXT NOT NULL,PRIMARY KEY(project,id))');
 const get=(p,id)=>{const row=db.prepare('SELECT data FROM team_delivery WHERE project=? AND id=?').get(p,id);return row?JSON.parse(row.data):null;};
 const cas=(run,next)=>{
  const update={...run,...next,revision:run.revision+1,updatedAt:clock()};
  const result=db.prepare('UPDATE team_delivery SET revision=?,data=? WHERE project=? AND id=? AND revision=?')
   .run(update.revision,JSON.stringify(update),run.projectKey,run.id,run.revision);
  return result.changes===1?update:null;
 };
 const view=x=>x?structuredClone(x):null;
 const busy=new Map();
 async function advance(projectKey,id){
  let run=get(projectKey,id);
  if(!run)throw Error('delivery_run_not_found');
  for(let i=0;i<6;i++){
   if(['ready','blocked'].includes(run.state)||await authorize(view(run))!==true)return view(run);
   if(run.state==='planned'){
    const claimed=cas(run,{state:'observing'});
    if(!claimed)return view(get(projectKey,id));
    run=claimed;
    if(await authorize(view(run))!==true)return view(run);
    try{await start(view(run));}catch{return view(run);}
   }
   let evidence;
   try{evidence=await inspect(view(run));}catch{return view(run);}
   if(await authorize(view(run))!==true)return view(run);
   const next=readDeliveryEvidence(evidence,run,clock());
   if(!next)return view(run);
   const update=next.terminal?{...next.patch,state:next.terminal}:
    {...next.patch,state:'planned',step:next.next,operationId:randomUUID()};
   const saved=cas(run,update);
   if(!saved)return view(get(projectKey,id));
   run=saved;
  }
  return view(run);
 }
 return {
  async enqueue(projectKey,input){
   const scope=exact(projectKey,input);
   if(input.confirm!==true||await authorize(view(scope))!==true)throw Error('delivery_approval_required');
   const run={...scope,state:'planned',step:'implement',operationId:randomUUID(),repairCount:0,revision:1};
   db.prepare('INSERT OR IGNORE INTO team_delivery VALUES (?,?,?,?)').run(projectKey,scope.id,run.revision,JSON.stringify(run));
   const pinned=get(projectKey,scope.id);
   if(!equal(pinned,scope))throw Error('delivery_scope_conflict');
   return view(pinned);
  },
  status:(projectKey,id)=>view(get(projectKey,id)),
  active(){
   return db.prepare('SELECT data FROM team_delivery').all().map(x=>JSON.parse(x.data))
    .filter(x=>['planned','observing'].includes(x.state)).map(x=>({projectKey:x.projectKey,id:x.id}));
  },
  tick(projectKey,id){
   let work=busy.get(projectKey);
   if(work&&work.id!==id)throw Error('delivery_project_busy');
   if(!work){
    const promise=advance(projectKey,id).finally(()=>busy.delete(projectKey));
    work={id,promise};busy.set(projectKey,work);
   }
   return work.promise;
  },
  async drain(){await Promise.allSettled([...busy.values()].map(w=>w.promise));},
  close(){db.close();}
 };
}
