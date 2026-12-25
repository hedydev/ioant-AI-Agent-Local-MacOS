import {createCeoRunnerState} from './ceo-runner-state.mjs';
import {DatabaseSync} from 'node:sqlite';
import {openSync,closeSync} from 'node:fs';
const ID=/^[A-Z]{2,12}-[0-9]{2,6}$/;
const priorities=['P0','P1','P2','P3','未排序'];
const statuses=['待开发','进行中','等待回执','待验收','阻塞','已完成','已暂停','协同','研究完成'];
const text=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const exact=(v,ks)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
export function parseTaskMarkdown(source){
 if(typeof source!=='string'||source.length>1_000_000)throw Error('ceo_import_invalid');
 const rows=[],seen=new Set();
 for(const line of source.split(/\r?\n/)){
  if(!/^\|\s*[A-Z]{2,12}-[0-9]{2,6}\s*\|/.test(line))continue;
  const cells=line.trim().slice(1,-1).split('|').map(x=>x.trim());
  if(cells.length!==5||!ID.test(cells[0])||seen.has(cells[0])||!cells.slice(1).every((x,i)=>text(x,i===3?30000:500)))throw Error('ceo_import_row_invalid');
  seen.add(cells[0]);const [id,project,title,legacyStatus,evidence]=cells;
  const status=/^已完成|^已建立|^已交付/.test(legacyStatus)?'已完成':/其他 Chat|协同/.test(legacyStatus)?'协同':/待设备|待验收|部分验收|部分完成|试点/.test(legacyStatus)?'待验收':/进行中/.test(legacyStatus)?'进行中':/待开始|待开发/.test(legacyStatus)?'待开发':/正式发布/.test(legacyStatus)?'已完成':'待验收';
  rows.push({id,project,title,status,priority:'未排序',evidence:'原状态：'+legacyStatus+'｜'+evidence});
 }
 if(!rows.length)throw Error('ceo_import_empty');return rows;
}
export function openCeoWorkbench(file,{now=Date.now}={}){
 if(file!==':memory:')try{closeSync(openSync(file,'wx',0o600));}catch(e){if(e.code!=='EEXIST')throw e;}
 const db=new DatabaseSync(file);db.exec(`PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS ceo_tasks(id TEXT PRIMARY KEY,project TEXT NOT NULL,title TEXT NOT NULL,status TEXT NOT NULL,priority TEXT NOT NULL,evidence TEXT NOT NULL,revision INTEGER NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS ceo_task_events(id TEXT NOT NULL,revision INTEGER NOT NULL,snapshot TEXT NOT NULL,actor TEXT NOT NULL,at INTEGER NOT NULL,PRIMARY KEY(id,revision));
 CREATE TABLE IF NOT EXISTS ceo_activity(id INTEGER PRIMARY KEY CHECK(id=1),state TEXT NOT NULL,task_id TEXT,note TEXT NOT NULL,at INTEGER NOT NULL,revision INTEGER NOT NULL);`);
 const q=(id)=>db.prepare('SELECT * FROM ceo_tasks WHERE id=?').get(id)??null;
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}};
 const log=(r,actor)=>db.prepare('INSERT INTO ceo_task_events VALUES(?,?,?,?,?)').run(r.id,r.revision,JSON.stringify(r),actor,r.updated_at);
 const validate=r=>{if(!exact(r,['id','project','title','status','priority','evidence'])||!ID.test(r.id)||!text(r.project,120)||!text(r.title,500)||!statuses.includes(r.status)||!priorities.includes(r.priority)||!(r.evidence===''||text(r.evidence,30000)))throw Error('ceo_task_invalid');};
 const insert=(r,actor)=>{validate(r);db.prepare('INSERT INTO ceo_tasks VALUES(?,?,?,?,?,?,1,?)').run(r.id,r.project,r.title,r.status,r.priority,r.evidence,now());const row=q(r.id);log(row,actor);return row;};
 const runner=createCeoRunnerState(db,file,{now,tx,taskExists:id=>!!q(id)});
 return {
  runner,
  reportedActivity(){return db.prepare('SELECT state,task_id,note,at FROM ceo_activity WHERE id=1').get()??null;},
  list(){return {runnerActivity:runner.observation(),rows:db.prepare('SELECT * FROM ceo_tasks ORDER BY id').all(),activity:db.prepare('SELECT * FROM ceo_activity WHERE id=1').get()??null,observedAt:now(),statuses,priorities};},
  importMarkdown(source){const rows=parseTaskMarkdown(source);return tx(()=>{if(db.prepare('SELECT count(*) AS n FROM ceo_tasks').get().n!==0)throw Error('ceo_import_already_initialized');for(const r of rows)insert(r,'migration');return {count:rows.length};});},
  add(r){return tx(()=>insert(r,'owner'));},
  update({id,expectedRevision,patch}){if(!ID.test(id)||!Number.isSafeInteger(expectedRevision)||!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length||Object.keys(patch).some(k=>!['project','title','status','priority','evidence'].includes(k)))throw Error('ceo_task_invalid');
   return tx(()=>{const old=q(id);if(!old||old.revision!==expectedRevision)throw Error('ceo_task_conflict');const r={id,project:old.project,title:old.title,status:old.status,priority:old.priority,evidence:old.evidence,...patch};validate(r);
    db.prepare('UPDATE ceo_tasks SET project=?,title=?,status=?,priority=?,evidence=?,revision=revision+1,updated_at=? WHERE id=?').run(r.project,r.title,r.status,r.priority,r.evidence,now(),id);const row=q(id);log(row,'owner');return row;});},
  history(id){if(!ID.test(id)||!q(id))throw Error('ceo_task_invalid');return {events:db.prepare('SELECT revision,snapshot,actor,at FROM ceo_task_events WHERE id=? ORDER BY revision DESC LIMIT 100').all(id).map(e=>({...e,snapshot:JSON.parse(e.snapshot)}))};},
  reportActivity({state,taskId,note}){
   if(!['working','waiting','idle','paused'].includes(state)||!text(note,500)||
    (['working','waiting'].includes(state)?!ID.test(taskId??'')||!q(taskId):taskId!==null))throw Error('ceo_activity_invalid');
   return tx(()=>{db.prepare('INSERT INTO ceo_activity VALUES(1,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET state=excluded.state,task_id=excluded.task_id,note=excluded.note,at=excluded.at,revision=ceo_activity.revision+1').run(state,taskId,note,now());return db.prepare('SELECT * FROM ceo_activity WHERE id=1').get();});
  },
  close(){db.close();}
 };
}
