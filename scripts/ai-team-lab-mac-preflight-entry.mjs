import {existsSync,mkdirSync,writeFileSync,renameSync,lstatSync,realpathSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {createChatDockClient} from '../console/team-chatdock-client.mjs';
import {safeDirectory,readMacLabIdentity,readLocalLabReadiness,confirmMacLabLive,summarizeMacLabError} from './ai-team-lab-mac-preflight.mjs';

const [mode,serverModule]=process.argv.slice(2);
const temp=safeDirectory(realpathSync(tmpdir()));
const receiptDir=join(temp,'openclaw-ai-team-lab-preflight');
const base={schema:2,project:'AI-Team-Lab',mode,readOnly:true,messagesSent:0,
 chatsCreated:0,automaticDispatchChanged:false,realDispatchReady:false};
const steps=[];
let server,started=false,result={...base,steps};
const step=async(name,fn)=>{
 const then=Date.now();
 try{const output=await fn();steps.push({name,elapsedMs:Date.now()-then,state:'read'});return output;}
 catch(e){steps.push({name,elapsedMs:Date.now()-then,state:'stopped'});result.stoppedAt=name;throw e;}
};
try{
 if(mode==='--result'){
  const fd=await import('node:fs/promises');
  const root=safeDirectory(receiptDir),path=join(root,'latest.json');
  const info=await fd.lstat(path);if(!info.isFile()||info.isSymbolicLink()||info.size>20000)throw Error('LAB_RECEIPT_UNSAFE');
  console.log(await fd.readFile(path,'utf8'));process.exit(0);
 }
 const lab=join(homedir(),'Documents','workspace','openclaw-ai-team-lab');
 const qa=mode==='--open-isolated'?join(temp,'chatdock-live03-i1DwgQ'):undefined;
 const s=await step('local_identity',()=>readMacLabIdentity(lab,qa));
 const readiness=await step('local_enrollment',()=>readLocalLabReadiness(s));
 Object.assign(result,{localBindingsVerified:true,...readiness,liveMembershipVerified:false});
 if(mode!=='--open-isolated')result.code='LAB_LOCAL_ONLY';
 else{
  const {createSessionManagerServer}=await import(pathToFileURL(serverModule).href);
  server=createSessionManagerServer({env:{},host:'127.0.0.1',port:s.runtime.port,dataDir:s.runtime.dir,providerJobTabs:true});
  if(server.store.listProfiles().length!==1||!server.store.getProfile(s.accountId))throw Error('LAB_QA_PROFILE_MISMATCH');
  const handler=server.server.listeners('request')[0];
  server.server.removeAllListeners('request');
  server.server.on('request',(req,res)=>{
   const path=String(req.url??'').split('?')[0];
   if(req.method==='GET'&&(/^\/v1\/provider\/(?:runtime|accounts|projects|project-conversations)$/.test(path)||
      /^\/v1\/provider\/conversations\/[a-f0-9-]{36}\/active-job$/.test(path)))return handler(req,res);
   res.writeHead(405,{'cache-control':'no-store'});res.end();
  });
  await step('isolated_provider_start',()=>server.listen());started=true;
  console.error('Checking only the existing isolated QA Chrome profile. Sign in there if prompted.');
  const client=createChatDockClient({baseUrl:'http://127.0.0.1:'+s.runtime.port,token:s.runtime.token,timeoutMs:35000});

  const knownAccounts=await step('isolated_account_ready',async()=>{
   const started=Date.now();
   do{
    const a=(await client.accounts()).accounts??[];
    if(a.length===1&&a[0].id===s.accountId&&a[0].authorized===true&&a[0].state==='ready'&&a[0].runtime?.providerAuthorizationReady===true)return a;
    await wait(1500);
   }while(Date.now()-started<30000);
   throw Error('LAB_ACCOUNT_NOT_READY');
  });
  Object.assign(result,await confirmMacLabLive(s,client,{step,knownAccounts,onMembershipVerified:()=>{result.liveMembershipVerified=true;}}));
 }
}catch(e){
 Object.assign(result,summarizeMacLabError(e));
}finally{
 if(started)try{await server.close();}catch{result.closeWarning='LAB_QA_CLOSE_UNVERIFIED';}
}
try{
 if(!existsSync(receiptDir))mkdirSync(receiptDir,{mode:0o700});
 const dir=safeDirectory(receiptDir),info=lstatSync(dir);
 if(info.uid!==process.getuid()||(info.mode&0o077)!==0)throw Error('unsafe');
 const pending=join(dir,'receipt-'+process.pid+'.json');
 writeFileSync(pending,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
 renameSync(pending,join(dir,'latest.json'));
}catch{result.receiptSaved=false;}
console.log(JSON.stringify(result,null,2));
if(!['LAB_LOCAL_ONLY','LAB_SESSIONS_VERIFIED'].includes(result.code))process.exitCode=1;
