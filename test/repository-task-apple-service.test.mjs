import test from 'node:test';import assert from 'node:assert/strict';
import {inspectAppleCwdService,DT_SERVICE} from '../integrations/chatgpt-openclaw/repository-task-apple-service.mjs';
import {probeRepositoryTask} from '../integrations/chatgpt-openclaw/repository-task-recovery.mjs';
function fixture(){
 const row={pid:87654,ppid:1,pgid:87654,name:'DTServiceHub',executable:DT_SERVICE};let psCalls=0;
 const options={rows:[row],record:{steps:[{processGroupAbsent:true}]},repo:'/fixture',recordedGroupsExited:true,
  identity:async()=>({executable:DT_SERVICE,binarySha256:'a'.repeat(64)}),
  command:async(file,args)=>{
   if(file==='/bin/ps'){psCalls++;return {ok:true,stdout:`87654 1 87654 ${process.getuid()} Wed Dec  2 00:55:46 2026 ${DT_SERVICE}\n`};}
   if(file==='/usr/bin/codesign'){assert.equal(args[3],'=identifier "com.apple.DTServiceHub" and anchor apple');return {ok:true,stdout:''};}
   return {ok:true,stdout:'p87654\nfcwd\na \nn/fixture\nftxt\nar\nn'+DT_SERVICE+'\n'};
  }};
 return {row,options,psCalls:()=>psCalls};
}
test('classifies exact signed detached Xcode service with only inherited project cwd and stable process identity',async()=>{
 const f=fixture(),r=await inspectAppleCwdService(f.row,f.options);assert.equal(r.appleSignatureVerified,true);assert.equal(r.projectReferences,'cwd_only');assert.equal(f.psCalls(),2);
});
for(const variant of ['path','parent','group','child','live-group','legacy','signature','project-file','pid-reuse','unavailable','identity'])test('retains blocker for '+variant,async()=>{
 const f=fixture();
 if(variant==='path')f.row.executable='/tmp/DTServiceHub';
 if(variant==='parent')f.row.ppid=2;
 if(variant==='group')f.row.pgid=123;
 if(variant==='child')f.options.rows.push({pid:87655,ppid:87654});
 if(variant==='live-group')f.options.recordedGroupsExited=false;
 if(variant==='legacy')f.options.record.steps[0].processGroupAbsent=undefined;
 const original=f.options.command;let count=0;
 f.options.command=async(file,args)=>{
  const r=await original(file,args);
  if(variant==='signature'&&file==='/usr/bin/codesign')r.ok=false;
  if(variant==='project-file'&&file.endsWith('lsof'))r.stdout+='f12\nau\nn/fixture/build.db\n';
  if(variant==='pid-reuse'&&file==='/bin/ps'&&++count===2)r.stdout=r.stdout.replace('00:55:46','00:55:47');
  if(variant==='unavailable')r.truncated=true;
  if(variant==='identity'&&file==='/bin/ps')r.stdout=r.stdout.replace('87654 1 87654','87654 2 87654');
  return r;
 };
 assert.equal(await inspectAppleCwdService(f.row,f.options),null);
});
test('probe classifies services only after every recorded command/runner group ended and keeps arbitrary cwd blockers',async()=>{
 const record={runnerPid:99999999,steps:[{processId:99999998,processGroupAbsent:true}]};let checks=0;
 const command=async file=>({ok:true,stdout:file.endsWith('lsof')?'p87654\nn/fixture\np87655\nn/fixture\n':`87654 1 87654 ${DT_SERVICE}\n87655 1 87655 /tmp/work\n`});
 const r=await probeRepositoryTask(record,{repo:'/fixture'},{command,appleService:async()=>{checks++;return {pid:87654,appleSignatureVerified:true};}});
 assert.equal(checks,1);assert.deepEqual(r.scopedProcessIds,[87655]);assert.equal(r.ignoredAppleServices[0].pid,87654);
 await probeRepositoryTask({...record,steps:[{}]},{repo:'/fixture'},{command,appleService:async()=>{assert.fail('no legacy exemption');}});
});
