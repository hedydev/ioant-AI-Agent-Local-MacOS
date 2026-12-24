// Local-only deterministic child supervisor. No shell eval, network or model.
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {isAbsolute} from 'node:path';
import {existsSync} from 'node:fs';
import {openCeoWorkbench} from '../console/ceo-workbench-store.mjs';
const [ledgerFile,taskId,step,separate,command,...args]=process.argv.slice(2);
if(!isAbsolute(ledgerFile??'')||!existsSync(ledgerFile)||separate!=='--'||!command)throw Error('Usage: node scripts/ceo-runner.mjs <absolute ledger> <task ID> <step> -- <executable> [args]');
const ledger=openCeoWorkbench(ledgerFile),runId=randomUUID();let child,timer,finished=false,leaseError=false;
try{
 ledger.runner.begin({runId,taskId,step});
 const outcome=await new Promise((resolve)=>{
  try{child=spawn(command,args,{stdio:'inherit',shell:false});}catch{resolve({code:1});return;}
  const beat=()=>{if(finished||child.exitCode!==null||child.signalCode!==null)return;try{ledger.runner.heartbeat(runId);}catch{leaseError=true;clearInterval(timer);}};
  child.once('spawn',()=>{beat();if(!leaseError)timer=setInterval(beat,4000);});
  child.once('error',()=>resolve({code:1}));child.once('close',(code,signal)=>resolve({code:code??1,signal}));
  for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>{if(child.exitCode===null&&child.signalCode===null)child.kill(sig);});
 });
 finished=true;clearInterval(timer);
 if(!leaseError)try{ledger.runner.finish(runId,outcome.code===0&&!outcome.signal);}catch{leaseError=true;}
 if(leaseError)console.error('Runner status receipt unavailable; command exit is reported separately.');
 process.exitCode=outcome.code;
}finally{clearInterval(timer);ledger.close();}
