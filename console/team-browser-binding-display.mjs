import {randomUUID} from 'node:crypto';
import {writeFile,rename,unlink,lstat} from 'node:fs/promises';
import {dirname,isAbsolute,join} from 'node:path';
import {readFileSync,lstatSync} from 'node:fs';

const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const providerProject=v=>typeof v==='string'&&/^g-p-[a-f0-9]{32}$/.test(v);
const label=v=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,100):'';
const memberStates=new Set(['idle','working','paused','blocked','handoff_pending','replacement_pending','unbound','retired','error','offline']);
const nodeStates=new Set(['verified','not_ready','account_unverified','unreachable','incompatible','unknown','unconfigured']);
const known=(v,options)=>options.has(v)?v:'unknown';

// A minimal owner-local view. The page never receives a provider account ID,
// chat body, URL, task data, key, token or authority to change a binding.
export function projectBrowserBindingRows({projects,members,scope,health,nodeLabel,busy}){
 const rows=[],seen=new Set();
 for(const p of projects){
  for(const m of members(p.projectKey)){
   if(!m.session_key||['retired','replacement_pending','unbound'].includes(m.state))continue;
   let s;try{s=scope(p.projectKey,m.id,m.generation);}catch{continue;}
   if(!s||s.projectKey!==p.projectKey||s.memberId!==m.id||s.generation!==m.generation||
    s.conversationId!==m.session_key||!uuid(s.conversationId)||!providerProject(s.projectId)||
    !Number.isSafeInteger(s.generation)||s.generation<1)continue;
   const route=s.projectId+'|'+s.conversationId;
   if(seen.has(route))throw Error('ambiguous_browser_binding');
   seen.add(route);
   const n=health?.nodes?.find(n=>n.id===s.writerNodeId);
   const node=label(s.ordinaryProfile?s.ordinaryProfile.nodeLabel+' · '+s.ordinaryProfile.profileLabel:s.route==='ordinary_selection_required'?'普通 Chrome Profile 待选择':s.writerNodeId?nodeLabel(s.writerNodeId):'');
   const employee=label(m.name),project=label(p.label||p.projectKey),role=label(m.role);
   if(!employee||!project||!role)continue;
   rows.push({projectId:s.projectId,conversationId:s.conversationId,project,employee,role,
    generation:s.generation,node:node||'默认路由（节点未核验）',nodeState:known(n?.state,nodeStates),
    employeeState:known(m.state,memberStates),communicating:busy(p.projectKey,m.id)===true,
    route:['selected','ordinary_chrome','ordinary_selection_required'].includes(s.route)?'selected':'default'});
   if(rows.length>320)throw Error('browser_binding_limit');
  }
 }
 return rows;
}

// Explicit owner-private activation survives service restarts. Environment
// values override the file only when both inputs are supplied.
export function readBrowserBindingConfig(dataRoot,env=process.env){
 if(env.OPENCLAW_TEAM_BINDING_DISPLAY_FILE){
  return {file:env.OPENCLAW_TEAM_BINDING_DISPLAY_FILE,profiles:String(env.OPENCLAW_TEAM_BINDING_DISPLAY_PROFILES||'').split(',').map(x=>x.trim()).filter(Boolean)};
 }
 const file=join(dataRoot,'browser-binding-display.json');
 let info;try{info=lstatSync(file);}catch(e){if(e.code==='ENOENT')return null;throw e;}
 if(!info.isFile()||(info.mode&0o077)!==0||info.size>4096)throw Error('unsafe_browser_binding_configuration');
 const v=JSON.parse(readFileSync(file,'utf8'));
 if(v?.schemaVersion!==1||Object.keys(v).some(k=>!['schemaVersion','file','profiles'].includes(k))||
  typeof v.file!=='string'||!Array.isArray(v.profiles))throw Error('invalid_browser_binding_configuration');
 return {file:v.file,profiles:v.profiles};
}

export function startBrowserBindingPublisher({file,profiles,readRows,intervalMs=10000,now=Date.now,onError=()=>{}}){
 if(!isAbsolute(file)||!Array.isArray(profiles)||profiles.length<1||profiles.length>16||
  profiles.some(p=>!uuid(p))||new Set(profiles).size!==profiles.length)throw Error('invalid_browser_binding_configuration');
 let active=null,closed=false;
 async function publish(){
  const parent=await lstat(dirname(file));
  if(!parent.isDirectory()||(parent.mode&0o022)!==0)throw Error('unsafe_browser_binding_directory');
  const rows=await readRows();if(closed)return;
  const snapshot={schemaVersion:1,observedAt:now(),allowedBridgeProfiles:profiles,rows};
  const bytes=JSON.stringify(snapshot)+'\n';
  if(Buffer.byteLength(bytes)>512*1024)throw Error('browser_binding_snapshot_too_large');
  const temp=file+'.'+randomUUID()+'.tmp';
  try{await writeFile(temp,bytes,{flag:'wx',mode:0o600});await rename(temp,file);}
  finally{await unlink(temp).catch(()=>{});}
 }
 function tick(){if(closed||active)return active;active=publish().catch(()=>onError('browser_binding_snapshot_unavailable')).finally(()=>{active=null;});return active;}
 const timer=setInterval(tick,intervalMs);timer.unref?.();void tick();
 return {tick,async close(){closed=true;clearInterval(timer);await active;await unlink(file).catch(()=>{});}};
}
