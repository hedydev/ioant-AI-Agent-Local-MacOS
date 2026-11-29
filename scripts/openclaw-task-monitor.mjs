#!/usr/bin/env node
// One native companion's read-only metadata bridge. Parent EOF closes it.
import {join} from 'node:path';
import {createTaskMonitor} from '../console/task-monitor.mjs';
import {PRIVATE_ROOT} from '../console/config.mjs';
import {Diagnostics} from '../console/diagnostics.mjs';
if(process.argv.length>3||process.argv[2]&&process.argv[2]!=='--once')throw Error('use_once_or_no_arguments');
const diagnostics=await new Diagnostics(join(PRIVATE_ROOT,'task-monitor-diagnostics'),{kind:'task-monitor'}).init();
const sample=createTaskMonitor();let stopped=false,timer;
const close=async()=>{if(stopped)return;stopped=true;clearTimeout(timer);await diagnostics.close();process.exit(0);};
process.on('SIGTERM',close);process.on('SIGINT',close);process.stdout.on('error',close);
if(process.argv[2]!=='--once'){process.stdin.resume();process.stdin.on('end',close);}
diagnostics.record('monitor_started',{source:'companion',pid:process.pid});
let previous='';
async function tick(){
 try{
  const snapshot=await sample();
  if(stopped)return;
  process.stdout.write(JSON.stringify(snapshot)+'\n');
  const state=JSON.stringify([snapshot.transport,snapshot.counts,snapshot.warnings]);
  if(state!==previous){diagnostics.record('monitor_state_changed',{state:snapshot.transport,count:snapshot.tasks.length});previous=state;}
 }catch{diagnostics.record('monitor_read_failed',{level:'warn',reason:'status_unavailable'});process.stdout.write(JSON.stringify({schemaVersion:1,at:new Date().toISOString(),error:'status_unavailable'})+'\n');}
 if(process.argv[2]==='--once')return close();
 if(!stopped)timer=setTimeout(tick,3000);
}
await tick();
