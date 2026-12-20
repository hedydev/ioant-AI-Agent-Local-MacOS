import {createServer} from 'node:http';
import {executionCommand,GIT_ARGS} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';
import {isDeliveryCommit} from './team-delivery-evidence.mjs';

const host='127.0.0.1';
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',
 mjs:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json; charset=utf-8'};
const safeFile=p=>typeof p==='string'&&p.length<200&&p.split('/').every(part=>/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(part))&&
 Object.hasOwn(mime,p.split('.').at(-1));
const key=r=>JSON.stringify([r.projectKey,r.targetId,r.id,r.requestRevision,r.version,r.phaseId,r.operationId,r.candidate]);
const closedServer=async server=>{
 if(!server.listening)return;
 await new Promise(resolve=>{server.close(()=>resolve());server.closeAllConnections?.();});
};

export function createTeamStaticPreview({resolveTarget,run=executionCommand,clock=Date.now,http=fetch}){
 if([resolveTarget,run,clock,http].some(fn=>typeof fn!=='function'))throw Error('static_preview_adapter_required');
 const entries=new Map();
 let closed=false;
 async function load(r){
  if(closed||r?.step!=='preview'||!isDeliveryCommit(r.candidate)||!r.operationId)throw Error('static_preview_scope_invalid');
  const t=await resolveTarget(r);
  if(t?.verified!==true||t.projectKey!==r.projectKey||t.targetId!==r.targetId||t.commit!==r.candidate||
     !Array.isArray(t.files)||!t.files.includes('index.html')||t.files.length>80||
     !t.files.every(safeFile)||new Set(t.files).size!==t.files.length||
     !Number.isSafeInteger(t.ttlMs)||t.ttlMs<1000||t.ttlMs>7_200_000)
   throw Error('static_preview_target_unverified');
  const files=new Map();let total=0;
  for(const p of t.files){
   const result=await run('/usr/bin/git',[...GIT_ARGS,'show',r.candidate+':'+p],{cwd:t.path,timeout:8000,limit:524288});
   if(!result.ok||result.processGroupAbsent!==true||result.truncated===true||typeof result.stdout!=='string')
    throw Error('static_preview_asset_unverified');
   const bytes=Buffer.from(result.stdout);total+=bytes.length;
   if(total>8*1024*1024)throw Error('static_preview_size_exceeded');
   files.set('/'+p,{bytes,type:mime[p.split('.').at(-1)]});
  }
  const again=await resolveTarget(r);
  if(closed||again?.verified!==true||again.projectKey!==t.projectKey||again.commit!==t.commit||again.targetId!==t.targetId||
     again.path!==t.path||again.ttlMs!==t.ttlMs||JSON.stringify(again.files)!==JSON.stringify(t.files))
   throw Error('static_preview_scope_changed');
  const expiresAt=clock()+t.ttlMs;
  let address;
  const server=createServer((req,res)=>{
   if(clock()>=expiresAt){res.writeHead(410);return res.end();}
   if(req.socket.remoteAddress!==host||req.headers.host!==address){res.writeHead(403);return res.end();}
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
   const asset=files.get(req.url==='/'?'/index.html':req.url);
   if(!asset){res.writeHead(404);return res.end();}
   res.writeHead(200,{'content-type':asset.type,'content-length':asset.bytes.length,'cache-control':'no-store',
    'x-content-type-options':'nosniff','referrer-policy':'no-referrer',
    'content-security-policy':"default-src 'self'; connect-src 'none'; object-src 'none'; frame-ancestors 'none'"});
   res.end(req.method==='HEAD'?undefined:asset.bytes);
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,host,resolve);});
  address=host+':'+server.address().port;
  const timer=setTimeout(()=>{void closedServer(server);},t.ttlMs);timer.unref();
  server.unref();
  return {server,timer,url:'http://'+address+'/',expiresAt,index:files.get('/index.html').bytes};
 }
 return {
  async start(r){
   const id=key(r);
   if(closed)throw Error('static_preview_closed');
   if(!entries.has(id))entries.set(id,load(structuredClone(r)));
   await entries.get(id);
  },
  async inspect(r){
   const op=entries.get(key(r));if(!op||closed)return null;
   const p=await op;
   if(!p.server.listening||p.expiresAt<=clock())return null;
   const target=await resolveTarget(r);
   if(target?.verified!==true||target.projectKey!==r.projectKey||target.targetId!==r.targetId||target.commit!==r.candidate)return null;
   const page=await http(p.url,{signal:AbortSignal.timeout(2500),redirect:'error'});
   if(!page.ok||!Buffer.from(await page.arrayBuffer()).equals(p.index))return null;
   return {verified:true,operationId:r.operationId,projectKey:r.projectKey,targetId:r.targetId,step:'preview',commit:r.candidate,
    outcome:'passed',httpVerified:true,url:p.url,expiresAt:p.expiresAt};
  },
  async close(){
   closed=true;
   const all=await Promise.allSettled(entries.values());
   entries.clear();
   await Promise.all(all.filter(x=>x.status==='fulfilled').map(({value:v})=>{clearTimeout(v.timer);return closedServer(v.server);}));
  }
 };
}

export function withTeamStaticPreview(adapter,preview){
 if(typeof adapter?.start!=='function'||typeof adapter.inspect!=='function'||typeof preview?.start!=='function'||
    typeof preview.inspect!=='function'||typeof preview.close!=='function')throw Error('static_preview_adapter_required');
 return {...adapter,start:(r,stores)=>r.step==='preview'?preview.start(r):adapter.start(r,stores),
  inspect:(r,stores)=>r.step==='preview'?preview.inspect(r):adapter.inspect(r,stores),
  async close(){await preview.close();await adapter.close?.();}};
}
