import {parseOwnerDmAttachments} from './team-owner-dm-attachments.mjs';
import {request} from 'node:http';
import {closeSync,constants,fstatSync,lstatSync,openSync,readFileSync,realpathSync} from 'node:fs';
import {dirname,isAbsolute} from 'node:path';

const members=['accountId','projectId','conversationId','requestId'];
const id=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const safe=s=>s.uid===process.getuid()&&(s.mode&0o077)===0;
const failure=()=>Error('screenshot_local_bridge_unverified');
function get(path){
 if(!isAbsolute(path??''))throw failure();
 const dir=dirname(path);
 const stat=lstatSync(dir);
 if(realpathSync(dir)!==dir||!stat.isDirectory()||!safe(stat))throw failure();
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const st=fstatSync(fd);
  if(!st.isFile()||!safe(st)||st.nlink!==1||st.size<1||st.size>2048)throw failure();
  const v=JSON.parse(readFileSync(fd,'utf8'));
  if(!v||Object.keys(v).length!==4||!id(v.accountId)||!/^g-p-[a-f0-9]{32}$/.test(v.projectId??'')||
     !/^[a-f0-9]{64}$/.test(v.secret??'')||!isAbsolute(v.socketPath??'')||dirname(v.socketPath)!==dir||
     Buffer.byteLength(v.socketPath)>100||!/\/shot-[a-z0-9_-]+\.sock$/.test(v.socketPath))throw failure();
  return Object.freeze(v);
 }finally{closeSync(fd);}
}
function ask(config,packet){
 const node=lstatSync(config.socketPath);
 if(!node.isSocket()||!safe(node))throw failure();
 const data=JSON.stringify(packet);
 return new Promise((resolve,reject)=>{
  const req=request({socketPath:config.socketPath,path:'/permit',method:'POST',signal:AbortSignal.timeout(12000),
   headers:{authorization:'Bearer '+config.secret,'content-type':'application/json','content-length':Buffer.byteLength(data)}},res=>{
   let size=0;const out=[];
   res.on('data',chunk=>{size+=chunk.length;if(size>2048){reject(failure());res.destroy();}else out.push(chunk);});
   res.on('error',()=>reject(failure()));
   res.on('end',()=>{
    try{
     const json=JSON.parse(Buffer.concat(out).toString('utf8'));
     if(res.statusCode!==201||json.ok!==true||json.requestId!==packet.scope.requestId||json.expiresAt!==packet.expiresAt)throw failure();
     resolve(json);
    }catch{reject(failure());}
   });
  });
  req.on('error',()=>reject(failure()));req.end(data);
 });
}

export function createTeamLocalScreenshotPoster({configPath,baseUrl,token,fetchImpl=globalThis.fetch,clock=Date.now,ownerFiles=false}={}){
 const config=get(configPath),base=new URL(baseUrl??'');
 if(base.origin!==('http://127.0.0.1:'+base.port)||!base.port||base.port==='38473'||base.pathname!=='/'||base.search||base.hash||
    base.username||base.password||typeof token!=='string'||!token.trim()||/[\r\n]/.test(token))throw failure();
 return async function post(q,{revalidate}={}){
  const f=q?.attachments?.[0];
  if(q?.accountId!==config.accountId||q.projectId!==config.projectId||!id(q.conversationId)||!id(q.requestId)||q.modelMode!=='instant'||
     !Array.isArray(q.attachments)||!q.attachments.length||q.attachments.length>(ownerFiles?2:1)||typeof q.text!=='string'||q.text.length<1||q.text.length>8192||
     typeof f?.dataBase64!=='string'||f.dataBase64.length>1400000||typeof revalidate!=='function'||await revalidate()!==true)throw failure();
  const now=clock(),expiresAt=now+95000;
  const scope=Object.fromEntries(members.map(k=>[k,q[k]]));
  const parsed=ownerFiles?parseOwnerDmAttachments(q.attachments):null;
  const file=ownerFiles?null:Object.fromEntries(['name','mime','size','sha256'].map(k=>[k,f[k]]));
  await ask(config,ownerFiles?{kind:'owner_files',scope,files:parsed.manifest,expiresAt}:{scope,file,expiresAt});
  // Any revocation or rebind during the IPC round trip blocks the public provider request.
  // Never obtain a second permit or replay a POST, even if the result is missing.
  if(await revalidate()!==true||clock()>=expiresAt)throw failure();
  const url=new URL('/v1/provider/conversations/'+q.conversationId+'/messages',base);
  url.searchParams.set('accountId',q.accountId);
  const r=await fetchImpl(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(24000),
   headers:{authorization:'Bearer '+token,'content-type':'application/json'},
   body:JSON.stringify({projectId:q.projectId,requestId:q.requestId,text:q.text,modelMode:'instant',attachments:parsed?.wire??[f]})});
  if(!r.ok)throw failure();
  const v=await r.json();
  if(!id(v?.job?.id)||!members.every(k=>v.job[k]===scope[k]))throw failure();
  return v;
 };
}

export const createTeamLocalOwnerFilePoster=options=>createTeamLocalScreenshotPoster({...options,ownerFiles:true});
