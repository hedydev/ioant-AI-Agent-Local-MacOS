// Owner-local Dot polling client. Only the exact private grant file, project
// and permitted queue operations are used. No shell invocation, no remote
// ChatGPT API, no user-message impersonation. Claim values stay in local I/O.
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {openTeamSecretaryQueue} from '../console/team-secretary-queue.mjs';
const [verb,root,project,id]=process.argv.slice(2);
if(!['list','status','claim','report'].includes(verb)||!isAbsolute(root??'')||!/^[A-Za-z0-9_-]{1,128}$/.test(project??''))throw Error('secretary_worker_usage');
function privatePath(p,isDirectory=false){
 const s=lstatSync(p);
 if(s.isSymbolicLink()||s.uid!==process.getuid()||s.mode&0o077||!(isDirectory?s.isDirectory():s.isFile()))throw Error('secretary_worker_path_not_private');
 return realpathSync(p);
}
const dir=privatePath(root,true);
const grant=JSON.parse(readFileSync(privatePath(join(dir,'worker-grant.json')),'utf8'));
if(grant.schemaVersion!==1||grant.workerId!=='dot-wow'||!Array.isArray(grant.projects)||grant.projects.some(p=>typeof p!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(p))||!grant.projects.includes(project))throw Error('secretary_worker_denied');
const file=privatePath(join(dir,'secretary.sqlite'));
const secret=Symbol('owner-local-worker');
const q=openTeamSecretaryQueue(file,{
 settingsRequired:grant.requireSettings===true,
 resolveActor:async(p,s)=>p===secret&&grant.projects.includes(s.project)?{verified:true,project:s.project,kind:'secretary',id:grant.workerId,generation:0}:null,
 authorize:async(a,{operation})=>a.kind==='secretary'&&['list','status','claim','report'].includes(operation),
 verifyTaskRef:async()=>false,verifyEvidence:async()=>false
});
try{
 let args={};
 if(['claim','report'].includes(verb)){
  const chunks=[];let bytes=0;for await(const chunk of process.stdin){bytes+=chunk.length;if(bytes>12288)throw Error('secretary_worker_input_too_large');chunks.push(chunk);}
  args=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const keys=verb==='claim'?['expectedRevision']:['expectedRevision','claim','summary','evidenceDigest','uncertain'];
  if(!args||Array.isArray(args)||typeof args!=='object'||Object.keys(args).some(k=>!keys.includes(k)))throw Error('secretary_worker_args_invalid');
 }
 const result=verb==='list'?await q.list(secret,project):await q[verb](secret,project,id,args);
 console.log(JSON.stringify(result));
}finally{q.close();}
