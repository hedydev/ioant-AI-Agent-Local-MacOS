import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';

const valid=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(v);
const allowedCodes=new Set(['message_not_submitted','message_receipt_unverified','execution_receipt_unverified','dispatch_receipt_unverified','provider_node_unavailable','bridge_transport_unavailable','attachment_receipt_unverified']);
const terminal=new Set(['receipt_verified','not_submitted_verified','node_recovered','attachment_read_reported','attachment_read_verified']);
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');

// Only locally derived BR recovery facts are accepted. Text from an employee or
// an ordinary Chat never becomes evidence, a recipient or an action here.
export function openSecretaryIncidents(file,{now=Date.now}={}){
 const db=new DatabaseSync(file);
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS secretary_incidents(
 project TEXT NOT NULL,id TEXT NOT NULL,member TEXT NOT NULL,generation INTEGER NOT NULL,
 source TEXT NOT NULL,reference TEXT NOT NULL,code TEXT NOT NULL,state TEXT NOT NULL,
 first_at INTEGER NOT NULL,last_at INTEGER NOT NULL,checked_at INTEGER,attempts INTEGER NOT NULL DEFAULT 0,last_result TEXT,
 PRIMARY KEY(project,id));
 CREATE TABLE IF NOT EXISTS secretary_incident_events(project TEXT NOT NULL,id TEXT NOT NULL,at INTEGER NOT NULL,kind TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS secretary_incident_project ON secretary_incidents(project,last_at DESC);
 CREATE TABLE IF NOT EXISTS secretary_incident_scan(project TEXT PRIMARY KEY,checked_at INTEGER NOT NULL,status TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS secretary_chat_diagnostics(project TEXT NOT NULL,member TEXT NOT NULL,generation INTEGER NOT NULL,binding TEXT NOT NULL,
 node TEXT NOT NULL,state TEXT NOT NULL,missing_count INTEGER NOT NULL,checked_at INTEGER NOT NULL,handoff TEXT NOT NULL,
 PRIMARY KEY(project,member,generation,binding));`);
 const get=db.prepare('SELECT * FROM secretary_incidents WHERE project=? AND id=?');
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 return {
  observe(p,m,g,f){
   if(![p,m,f?.reference].every(valid)||!Number.isSafeInteger(g)||g<1||!allowedCodes.has(f.code)||
    !['owner_work_chat','execution','dispatch','provider_node','attachment'].includes(f.source))throw Error('incident_scope_invalid');
   const id=digest([p,m,g,f.source,f.reference,f.code]),at=now();
   return tx(()=>{
    if(!get.get(p,id)){
     db.prepare("INSERT INTO secretary_incidents VALUES(?,?,?,?,?,?,?,'open',?,?,NULL,0,NULL)").run(p,id,m,g,f.source,f.reference,f.code,at,at);
     db.prepare("INSERT INTO secretary_incident_events VALUES(?,?,?,'detected')").run(p,id,at);
    }else db.prepare('UPDATE secretary_incidents SET last_at=? WHERE project=? AND id=?').run(at,p,id);
    return get.get(p,id);
   });
  },
  nodeHealth(p,m,g,node,state,kind='provider_api'){
   if(!['provider_api','chrome_bridge'].includes(kind))return;
   const bridge=kind==='chrome_bridge';
   if(bridge?(!/^ordinary-[a-f0-9]{16}$/.test(node)||!['connected','disconnected'].includes(state)):!['unreachable','not_ready','incompatible','account_unverified','verified'].includes(state))return;
   const code=bridge?'bridge_transport_unavailable':'provider_node_unavailable';
   const id=digest([p,m,g,'provider_node',node,code]);
   if(state!==(bridge?'connected':'verified')){
    const row=this.observe(p,m,g,{source:'provider_node',reference:node,code});
    if(row.state==='node_recovered')tx(()=>{
     db.prepare("UPDATE secretary_incidents SET state='open',last_at=?,checked_at=NULL WHERE project=? AND id=?").run(now(),p,id);
     db.prepare("INSERT INTO secretary_incident_events VALUES(?,?,?,'detected_again')").run(p,id,now());
    });
   }else if(get.get(p,id)?.state==='open')tx(()=>{
    db.prepare("UPDATE secretary_incidents SET state='node_recovered',checked_at=? WHERE project=? AND id=?").run(now(),p,id);
    db.prepare("INSERT INTO secretary_incident_events VALUES(?,?,?,'node_recovered')").run(p,id,now());
   });
  },
  checked(p,id,result){
   if(!['unverified','read_failed','receipt_verified','not_submitted_verified','attachment_read_reported','attachment_read_verified'].includes(result))throw Error('incident_result_invalid');
   return tx(()=>{const r=get.get(p,id);if(!r||terminal.has(r.state))return r;
    const at=now(),state=terminal.has(result)?result:'open';
    db.prepare('UPDATE secretary_incidents SET state=?,checked_at=?,attempts=attempts+1,last_result=? WHERE project=? AND id=?').run(state,at,result,p,id);
    if(r.last_result!==result)db.prepare('INSERT INTO secretary_incident_events VALUES(?,?,?,?)').run(p,id,at,result);
    return get.get(p,id);
   });
  },
  openReceiptPage(p,after=''){
   // Stable keyset rotation across historical unresolved incidents. Local
   // misses do not modify checked_at or consume network retry budget.
   return db.prepare("SELECT * FROM secretary_incidents WHERE project=? AND state='open' AND source IN ('dispatch','execution','owner_work_chat','attachment') AND id>? ORDER BY id LIMIT 16").all(p,after);
  },
  conversationDue(p,x,minMs=120000){
   const row=db.prepare('SELECT checked_at FROM secretary_chat_diagnostics WHERE project=? AND member=? AND generation=? AND binding=?').get(p,x.memberId,x.generation,x.binding);
   return row?now()-row.checked_at>=minMs:true;
  },
  conversationHealth(p,x,state,handoff){
   if(![p,x.memberId,x.nodeId].every(valid)||!x.binding||!/^[a-f0-9]{64}$/.test(x.binding)||!Number.isSafeInteger(x.generation)||x.generation<1||
     !['verified','missing','unverified'].includes(state)||!['not_applicable','old_work_unsettled','lead_unavailable','review_handoff'].includes(handoff))throw Error('chat_diagnostic_scope_invalid');
   return tx(()=>{
    const old=db.prepare('SELECT * FROM secretary_chat_diagnostics WHERE project=? AND member=? AND generation=? AND binding=?').get(p,x.memberId,x.generation,x.binding);
    if(old&&now()-old.checked_at<120000)return {state:old.state,count:old.missing_count,handoff:old.handoff};
    const count=state==='missing'?(old?.state==='missing'?Math.min(2,old.missing_count+1):1):0;
    const status=state!=='missing'||count<2?'not_applicable':handoff;
    db.prepare('INSERT INTO secretary_chat_diagnostics VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(project,member,generation,binding) DO UPDATE SET state=excluded.state,missing_count=excluded.missing_count,checked_at=excluded.checked_at,handoff=excluded.handoff').run(p,x.memberId,x.generation,x.binding,x.nodeId,state,count,now(),status);
    return {state,count,handoff:status};
   });
  },
  scan(p,status){
   if(!['checked','unavailable'].includes(status))throw Error('incident_scan_invalid');
   db.prepare('INSERT INTO secretary_incident_scan VALUES(?,?,?) ON CONFLICT(project) DO UPDATE SET checked_at=excluded.checked_at,status=excluded.status').run(p,now(),status);
  },
  list(p){return {rows:db.prepare("SELECT * FROM secretary_incidents WHERE project=? ORDER BY CASE state WHEN 'open' THEN 0 ELSE 1 END,last_at DESC,id LIMIT 100").all(p),scan:db.prepare('SELECT checked_at,status FROM secretary_incident_scan WHERE project=?').get(p)??null,chatDiagnostics:db.prepare('SELECT member,generation,binding,node,state,missing_count,checked_at,handoff FROM secretary_chat_diagnostics WHERE project=? ORDER BY checked_at DESC LIMIT 100').all(p)};},
  close(){db.close();}
 };
}

// One exact original-receipt query per sweep. No send, retry, recruitment,
// rebinding or task transfer methods are accepted by this interface.
export function createSecretaryIncidentWatch({projects,enabled,members,recovery,incidents,reconcileOriginal,reconcileEmployee=async()=>null,canCheckEmployee=()=>false,observeNodes=async()=>[],attachmentCandidates=()=>[],reconcileAttachment=async()=>null,conversationCandidates=()=>[],checkConversation=async()=>null,readLocalReceipt=async()=>null,now=Date.now,minCheckMs=60000,onError=()=>{}}){
 let pending=null,stopped=false,cursor=0;const projectProbe=new Map(),memberCursor=new Map(),receiptCursor=new Map();
 async function run(){
  const list=[...new Set(projects)];
  if(!list.length||stopped)return;
  const p=list[cursor++%list.length];
  try{
   if(!await enabled(p)||stopped)return;
   const candidates=[];
   let nodes=[],scanStatus='checked';
   try{const observed=await observeNodes(p);nodes=Array.isArray(observed)?observed:observed?.nodes??[];if(!Array.isArray(observed)&&observed?.complete!==true)scanStatus='unavailable';}catch(e){scanStatus='unavailable';onError(e);}
   if(!stopped&&await enabled(p))for(const n of nodes){
    if(![n.memberId,n.nodeId].every(valid)||!Number.isSafeInteger(n.generation)||n.generation<1)continue;
    incidents.nodeHealth(p,n.memberId,n.generation,n.nodeId,n.state,n.kind);
   }

   // A native scheduler or verified receipt consumer may settle the original
   // request before its next incident sweep. The live finding then disappears,
   // but the old incident must converge to the original durable evidence.
   let old=incidents.openReceiptPage(p,receiptCursor.get(p)??'');
   if(!old.length){receiptCursor.delete(p);old=incidents.openReceiptPage(p);}
   for(const row of old){
    if(stopped||!await enabled(p))return;
    receiptCursor.set(p,row.id);
    const result=await readLocalReceipt(p,row);
    if(stopped||!await enabled(p))return;
    if(result?.id!==row.reference||result.memberId!==row.member||result.generation!==row.generation||result.source!==row.source)continue;
    const allowed=row.source==='attachment'?['attachment_read_verified','attachment_read_reported']:row.source==='owner_work_chat'?['receipt_verified','not_submitted_verified']:['receipt_verified'];
    if(allowed.includes(result.state))incidents.checked(p,row.id,result.state);
   }

   for(const m of members(p)){
    if(stopped||!await enabled(p))return;
    if(!m.session_key||!['idle','working','waiting'].includes(m.state))continue;
    const card=recovery(p,m);
    if(!card||card.projectKey!==p||card.memberId!==m.id||card.generation!==m.generation)continue;
    for(const f of card.findings){
     if(!allowedCodes.has(f.code))continue;
     const row=incidents.observe(p,m.id,m.generation,f);
     if(((f.source==='owner_work_chat'&&f.code==='message_receipt_unverified')||(f.source==='execution'&&f.code==='execution_receipt_unverified'&&canCheckEmployee(p,m.id,m.generation,f.reference)===true))&&row.state==='open'&&
        (row.checked_at===null||now()-row.checked_at>=minCheckMs))candidates.push({m,row});
    }
   }
   if(!stopped&&await enabled(p))for(const a of await attachmentCandidates(p)){
    if(stopped||!await enabled(p))return;
    const row=incidents.observe(p,a.memberId,a.generation,{source:'attachment',reference:a.messageId,code:'attachment_receipt_unverified'});
    if(row.state==='open'&&(row.checked_at===null||now()-row.checked_at>=minCheckMs))candidates.push({m:{id:a.memberId,generation:a.generation},row});
   }
   const next=candidates.sort((a,b)=>(a.row.checked_at??0)-(b.row.checked_at??0)||a.row.first_at-b.row.first_at)[0];
   if(next&&!stopped&&await enabled(p)){
    const {row,m}=next;let outcome='unverified';
    try{
     const result=await (row.source==='owner_work_chat'?reconcileOriginal:row.source==='attachment'?reconcileAttachment:reconcileEmployee)(p,m.id,m.generation,row.reference);
     if(result?.id===row.reference&&result.memberId===m.id&&result.generation===m.generation){
      if(row.source==='attachment'&&result.state==='synthetic_read_verified')outcome='attachment_read_verified';
      else if(row.source==='attachment'&&result.state==='read_reported')outcome='attachment_read_reported';
      else if(row.source!=='attachment'&&result.state==='complete')outcome='receipt_verified';
      else if(row.source!=='attachment'&&result.state==='not_sent')outcome='not_submitted_verified';
     }
    }catch{outcome='read_failed';}
    incidents.checked(p,row.id,outcome);
   }
   // Avoid opening/scanning many browser sessions: only one exact membership
   // probe per project every two minutes, and rotate among employees.
   if(!stopped&&await enabled(p)&&(projectProbe.get(p)===undefined||now()-projectProbe.get(p)>=120000)){
    const pins=conversationCandidates(p);
    if(pins.length){
     const offset=(memberCursor.get(p)??0)%pins.length;
     for(let i=0;i<pins.length;i++){
      const x=pins[(offset+i)%pins.length];
      if(!incidents.conversationDue(p,x))continue;
      memberCursor.set(p,(offset+i+1)%pins.length);projectProbe.set(p,now());
      const result=await checkConversation(p,x);
      if(!stopped&&await enabled(p)&&result?.binding===x.binding&&result.memberId===x.memberId&&result.generation===x.generation)
       incidents.conversationHealth(p,x,result.state,result.handoff);
      break;
     }
    }
   }
   if(!stopped&&await enabled(p))incidents.scan(p,scanStatus);
  }catch(e){if(!stopped)try{if(await enabled(p))incidents.scan(p,'unavailable');}catch{};onError(e);}
 }
 return {poll(){if(stopped)return Promise.resolve();if(!pending)pending=run().finally(()=>{pending=null;});return pending;},
  async close(){stopped=true;await pending;}};
}
