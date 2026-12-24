import {randomUUID} from 'node:crypto';
import {closeSync,constants,fstatSync,lstatSync,openSync,readFileSync,renameSync,unlinkSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {homedir} from 'node:os';
export const RUNNER_TTL=15_000;
export const RUNNER_STEPS=Object.freeze(['test','build','git','diagnose','publish','receipt','inspect']);
const tasks=/^[A-Z]{2,12}-[0-9]{2,6}$/;
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const terminal=new Set(['step_succeeded','step_failed']);
const states=new Set(['queued','working','waiting',...terminal]);
const pathFor=ledger=>join(dirname(ledger),'ceo-runner-status.json');
function privateFile(path){
 const m=lstatSync(path);if(!m.isFile()||m.uid!==process.getuid()||(m.mode&0o077)!==0)throw Error('runner_private_file_required');return m;
}
function project(row){return row?{version:1,runId:row.run_id,taskId:row.task_id,step:row.step,state:row.state,startedAt:row.started_at,observedAt:row.at}:null;}
function fresh(record,stamp){return !!record&&Number.isSafeInteger(stamp)&&stamp>=record.observedAt&&stamp-record.observedAt<RUNNER_TTL&&record.observedAt>=record.startedAt;}
export function observeRunner(record,stamp=Date.now()){
 if(!record||Object.keys(record).length!==7||record.version!==1||!uuid.test(record.runId??'')||!tasks.test(record.taskId??'')||!RUNNER_STEPS.includes(record.step)||!states.has(record.state)||!Number.isSafeInteger(record.startedAt)||!Number.isSafeInteger(record.observedAt)||record.startedAt<=0||record.observedAt<record.startedAt)return null;
 return fresh(record,stamp)?record:{...record,state:'unknown'};
}
function publishAt(dest,record){try{privateFile(dest);}catch(e){if(e.code!=='ENOENT')throw e;}
 const tmp=dest+'.'+randomUUID()+'.tmp';let fd;
 try{fd=openSync(tmp,'wx',0o600);writeFileSync(fd,JSON.stringify(record));closeSync(fd);fd=undefined;renameSync(tmp,dest);}
 finally{if(fd!==undefined)closeSync(fd);try{unlinkSync(tmp);}catch(e){if(e.code!=='ENOENT')throw e;}}
}
// macOS launch agents must never open Documents or another protected path.
// Only the local, owner-enabled supervisor mirrors into ICD's own data dir.
function publish(file,record){
 if(file===':memory:')return;
 publishAt(pathFor(file),record);
 const marker=join(dirname(file),'ceo-runner-local-mirror.json');
 try{const m=privateFile(marker);if(m.size>256)return;const config=JSON.parse(readFileSync(marker,'utf8'));if(Object.keys(config).length!==2||config.version!==1||config.chatDockLocalMirror!==true)return;
  const dir=join(homedir(),'Library/Application Support/com.ioant.chatdock'),d=lstatSync(dir);if(!d.isDirectory()||d.uid!==process.getuid()||d.mode&0o077)return;publishAt(join(dir,'ceo-runner-status.json'),record);
 }catch(e){if(e.code!=='ENOENT')console.warn('runner_local_mirror_unavailable');}
}
export function readRunnerProjection(file,stamp=Date.now()){
 let fd;try{const a=privateFile(file);fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);const b=fstatSync(fd);if(!b.isFile()||b.ino!==a.ino||b.dev!==a.dev||b.uid!==process.getuid()||(b.mode&0o077)!==0||b.size>2048)return null;return observeRunner(JSON.parse(readFileSync(fd,'utf8')),stamp);}catch{return null;}finally{if(fd!==undefined)closeSync(fd);}
}
// A lease is a display fence, not permission to run a command or settle a task.
// Only the local supervising CLI writes it; no browser/employee write route.
export function createCeoRunnerState(db,file,{now,tx,taskExists}){
 db.exec('CREATE TABLE IF NOT EXISTS ceo_runner_activity(id INTEGER PRIMARY KEY CHECK(id=1),run_id TEXT NOT NULL,task_id TEXT NOT NULL,step TEXT NOT NULL,state TEXT NOT NULL,started_at INTEGER NOT NULL,at INTEGER NOT NULL,owner_pid INTEGER NOT NULL)');
 const current=()=>db.prepare('SELECT * FROM ceo_runner_activity WHERE id=1').get()??null;
 const save=(row)=>{db.prepare('INSERT INTO ceo_runner_activity VALUES(1,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET run_id=excluded.run_id,task_id=excluded.task_id,step=excluded.step,state=excluded.state,started_at=excluded.started_at,at=excluded.at,owner_pid=excluded.owner_pid').run(row.run_id,row.task_id,row.step,row.state,row.started_at,row.at,row.owner_pid);const record=project(row);publish(file,record);return record;};
 function livePid(pid){try{process.kill(pid,0);return true;}catch(e){return e.code!=='ESRCH';}}
 return {
  observation(){return observeRunner(project(current()),now());},
  begin({runId,taskId,step,ownerPid=process.pid}){if(!uuid.test(runId??'')||!tasks.test(taskId??'')||!taskExists(taskId)||!RUNNER_STEPS.includes(step)||ownerPid!==process.pid)throw Error('runner_scope_invalid');return tx(()=>{const old=current();if(old&&!terminal.has(old.state)&&(fresh(project(old),now())||livePid(old.owner_pid)))throw Error('runner_already_supervised');const at=now();return save({run_id:runId,task_id:taskId,step,state:'queued',started_at:at,at,owner_pid:ownerPid});});},
  heartbeat(runId){return tx(()=>{const old=current(),at=now();if(!old||old.run_id!==runId||old.owner_pid!==process.pid||terminal.has(old.state)||at<old.at)throw Error('runner_lease_lost');return save({...old,state:old.step==='receipt'?'waiting':'working',at});});},
  finish(runId,ok){if(typeof ok!=='boolean')throw Error('runner_receipt_invalid');return tx(()=>{const old=current(),at=now();if(!old||old.run_id!==runId||old.owner_pid!==process.pid||terminal.has(old.state)||at<old.at)throw Error('runner_lease_lost');return save({...old,state:ok?'step_succeeded':'step_failed',at});});}
 };
}
