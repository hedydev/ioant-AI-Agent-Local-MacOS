// A detached, Apple-signed Xcode service may retain cwd after all task work ended.
// This classifies cwd-only evidence; it never signals/restarts that shared service.
import {realpath,readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {executionEnvironment} from './project-execution-command.mjs';
export const DT_SERVICE='/Applications/Xcode.app/Contents/SharedFrameworks/DVTInstrumentsFoundation.framework/Resources/DTServiceHub';
async function binaryIdentity(){
 const executable=await realpath(DT_SERVICE),s=await stat(executable);
 if(!s.isFile()||s.size>16777216||(s.mode&0o022)!==0)throw Error('untrusted_apple_service');
 return {executable,binarySha256:createHash('sha256').update(await readFile(executable)).digest('hex')};
}
export async function inspectAppleCwdService(row,{rows,record,repo,recordedGroupsExited,command,identity=binaryIdentity}={}){
 try{
  if(row.name!=='DTServiceHub'||row.ppid!==1||row.pgid!==row.pid||!recordedGroupsExited||
   rows.some(r=>r.ppid===row.pid)||record.steps.at(-1)?.processGroupAbsent!==true)return null;
  const binary=await identity();
  if(![DT_SERVICE,binary.executable].includes(row.executable))return null;
  const args=['-p',String(row.pid),'-o','pid=,ppid=,pgid=,uid=,lstart=,comm='];
  const options={env:{...executionEnvironment(),LC_ALL:'C',TZ:'UTC'},timeout:5000,limit:8192};
  const before=await command('/bin/ps',args,options);
  if(!before.ok||before.truncated)return null;
  const m=before.stdout.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(.{24})\s+(.+)$/);
  const startedAt=m?Date.parse(m[5]+' UTC'):NaN;
  if(!m||+m[1]!==row.pid||+m[2]!==1||+m[3]!==row.pid||+m[4]!==process.getuid()||
   !Number.isFinite(startedAt)||![DT_SERVICE,binary.executable].includes(m[6]))return null;
  const signed=await command('/usr/bin/codesign',['--verify','--strict','-R','=identifier "com.apple.DTServiceHub" and anchor apple',binary.executable],{timeout:10000,limit:8192});
  if(!signed.ok||signed.truncated)return null;
  const files=await command('/usr/sbin/lsof',['-a','-p',String(row.pid),'-Ffan'],{timeout:10000,limit:262144});
  if(!files.ok||files.truncated)return null;
  let fd=null,hasCwd=false;
  for(const line of files.stdout.split('\n')){
   if(line.startsWith('f'))fd=line.slice(1);
   if(line.startsWith('n')&&(line.slice(1)===repo||line.slice(1).startsWith(repo+'/'))){
    if(fd!=='cwd')return null;hasCwd=true;
   }
  }
  if(!hasCwd)return null;
  const after=await command('/bin/ps',args,options);
  if(!after.ok||after.truncated||after.stdout.trim()!==before.stdout.trim())return null;
  return {pid:row.pid,ppid:row.ppid,pgid:row.pgid,name:row.name,
   startedAt:new Date(startedAt).toISOString(),...binary,appleSignatureVerified:true,
   projectReferences:'cwd_only',decision:'ignore_inherited_cwd_only_no_process_mutation'};
 }catch{return null;}
}
