import fs from 'node:fs';
import {join} from 'node:path';
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const validLabel=v=>typeof v==='string'&&v.length>0&&v.length<=80&&!/[\p{Cc}\p{Cf}]/u.test(v);
const percent=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
const bytes=v=>Number.isSafeInteger(v)&&v>=0;
const time=v=>Number.isSafeInteger(v)&&v>0;
export function readPrivateJson(file,max=65536){
 let fd;try{
  fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  const s=fs.fstatSync(fd);if(!s.isFile()||s.uid!==process.getuid()||s.mode&0o077||s.size<1||s.size>max)return null;
  return JSON.parse(fs.readFileSync(fd,'utf8'));
 }catch{return null;}finally{if(fd!==undefined)fs.closeSync(fd);}
}
export function validateHostSample(metrics){
 const m=metrics;if(!m||!percent(m.cpuPercent)||!bytes(m.memoryUsedBytes)||!bytes(m.memoryTotalBytes)||m.memoryTotalBytes===0||m.memoryUsedBytes>m.memoryTotalBytes||!bytes(m.diskUsedBytes)||!bytes(m.diskTotalBytes)||m.diskTotalBytes===0||m.diskUsedBytes>m.diskTotalBytes||!bytes(m.diskAvailableBytes)||m.diskAvailableBytes>m.diskTotalBytes||!percent(m.diskPercent))return null;
 return {cpuPercent:m.cpuPercent,memoryUsedBytes:m.memoryUsedBytes,memoryTotalBytes:m.memoryTotalBytes,diskUsedBytes:m.diskUsedBytes,diskTotalBytes:m.diskTotalBytes,diskAvailableBytes:m.diskAvailableBytes,diskPercent:m.diskPercent};
}
// Private local file only. Never read or expose SSH targets/credential config.
export function readHostMetrics(dataRoot,{now=Date.now,maxAgeMs=150000}={}){
 const raw=readPrivateJson(join(dataRoot,'host-metrics.json'));
 if(raw?.version!==1||!Array.isArray(raw.hosts)||raw.hosts.length>8)return [];
 const current=now(),seen=new Set(),rows=[];
 for(const r of raw.hosts){
  if(!validId(r?.id)||!validLabel(r.label)||seen.has(r.id))continue;seen.add(r.id);
  const observedAt=time(r.observedAt)&&r.observedAt<=current?r.observedAt:null;
  const checkedAt=time(r.checkedAt)&&r.checkedAt<=current?r.checkedAt:null;
  const sample=validateHostSample(r.metrics);
  const fresh=observedAt!==null&&current-observedAt<=maxAgeMs&&checkedAt!==null&&checkedAt>=observedAt;
  const state=r.state==='ok'&&sample&&fresh?'ok':r.state==='unavailable'&&checkedAt!==null&&current-checkedAt<=maxAgeMs?'unavailable':'stale';
  rows.push({id:r.id,label:r.label,state,observedAt,checkedAt,metrics:state==='ok'?sample:null});
 }
 return rows;
}
