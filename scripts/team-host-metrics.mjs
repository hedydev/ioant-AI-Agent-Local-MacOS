// Owner-local read-only collector; no web request executes SSH or shell commands.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readPrivateJson,validateHostSample} from '../console/team-host-metrics.mjs';
const exec=promisify(execFile);
const script='set -euo pipefail; export LC_ALL=C; printf "CPU\\n"; /usr/bin/top -l 2 -s 1 -n 0 | /usr/bin/grep "CPU usage" | /usr/bin/tail -1; printf "MEM\\n"; /usr/bin/vm_stat; printf "TOTAL\\n"; /usr/sbin/sysctl -n hw.memsize; printf "DISK\\n"; /bin/df -kP "$HOME" | /usr/bin/tail -1';
const sshTarget=s=>typeof s==='string'&&/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}@[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(s);
const quote=s=>"'"+s.replaceAll("'","'\\''")+"'";
export function parseHostSample(text){
 if(typeof text!=='string'||text.length>65536)throw Error('metrics_invalid');
 const cpu=text.match(/CPU usage: [\d.]+% user, [\d.]+% sys, ([\d.]+)% idle/);
 const page=text.match(/page size of (\d+) bytes/i);
 const pages=k=>{const m=text.match(new RegExp('^'+k+':\\s+(\\d+)\\.','m'));if(!m)throw Error('metrics_memory_missing');return Number(m[1]);};
 const total=text.match(/^TOTAL\n(\d+)\n/m),disk=text.match(/^DISK\n\S+\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)%\s+/m);
 if(!cpu||!page||!total||!disk)throw Error('metrics_missing');
 const metrics={cpuPercent:Math.round((100-Number(cpu[1]))*10)/10,memoryTotalBytes:Number(total[1]),memoryUsedBytes:Number(page[1])*(pages('Pages active')+pages('Pages wired down')+pages('Pages occupied by compressor')),diskTotalBytes:Number(disk[1])*1024,diskUsedBytes:Number(disk[2])*1024,diskAvailableBytes:Number(disk[3])*1024,diskPercent:Number(disk[4])};
 const checked=validateHostSample(metrics);if(!checked)throw Error('metrics_invalid');return checked;
}
export function validateHostConfig(config){
 if(config?.version!==1||!Array.isArray(config.hosts)||config.hosts.length<1||config.hosts.length>4)throw Error('host_config_invalid');
 const ids=new Set(),targets=new Set();return config.hosts.map(h=>{
  if(!h||!['local','ssh'].includes(h.kind)||typeof h.id!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(h.id)||ids.has(h.id)||typeof h.label!=='string'||!h.label.trim()||h.label.length>80||/[\p{Cc}\p{Cf}]/u.test(h.label)||Object.keys(h).sort().join(',')!==(h.kind==='local'?'id,kind,label':'id,kind,label,target')||h.kind==='ssh'&&!sshTarget(h.target))throw Error('host_config_invalid');
  const key=h.kind==='local'?'local':h.target;if(targets.has(key))throw Error('host_config_duplicate');ids.add(h.id);targets.add(key);return h;
 });
}
async function collect(h){
 const opt={timeout:12000,maxBuffer:65536,encoding:'utf8'};
 const result=h.kind==='local'?await exec('/bin/bash',['-c',script],opt):
  await exec('/usr/bin/ssh',['-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=4','-o','ServerAliveInterval=3','-o','ServerAliveCountMax=1','-T',h.target,'/bin/bash -c '+quote(script)],opt);
 return parseHostSample(result.stdout);
}
export async function sampleHosts(config,{previous=[],sample=collect,now=Date.now}={}){
 const hosts=validateHostConfig(config);
 return {version:1,hosts:await Promise.all(hosts.map(async h=>{
  const base={id:h.id,label:h.label};
  try{const metrics=validateHostSample(await sample(h));if(!metrics)throw Error('metrics_invalid');const at=now();return {...base,state:'ok',observedAt:at,checkedAt:at,metrics};}
  catch{const old=previous.find(r=>r.id===h.id&&r.label===h.label);return {...base,state:'unavailable',observedAt:Number.isSafeInteger(old?.observedAt)?old.observedAt:null,checkedAt:now(),metrics:null};}
 }))};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const file=process.argv[2];if(!file||!path.isAbsolute(file)||path.basename(file)!=='host-metrics.config.json')throw Error('host_config_path_invalid');
  const config=readPrivateJson(file),output=path.join(path.dirname(file),'host-metrics.json'),old=readPrivateJson(output);
  const snapshot=await sampleHosts(config,{previous:Array.isArray(old?.hosts)?old.hosts:[]});
  const tmp=output+'.'+randomUUID()+'.tmp';try{fs.writeFileSync(tmp,JSON.stringify(snapshot),{mode:0o600,flag:'wx'});fs.renameSync(tmp,output);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
  console.log(JSON.stringify({sampled:snapshot.hosts.length,available:snapshot.hosts.filter(h=>h.state==='ok').length}));
 }catch(e){console.error('Host metrics collection failed:',e.message);process.exitCode=1;}
}
