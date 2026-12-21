import {inspectProviderRuntime} from './team-chatdock-verification.mjs';
const id=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const title=x=>typeof x==='string'&&x.length<=180&&x.trim()!==''&&x!=='未命名聊天'&&!/[\p{Cc}\p{Cf}]/u.test(x)?x:null;
export async function readProjectChatMembership(client,{accountId,projectId,chatIds},maxPages=12){
 const unique=[...new Set(chatIds)];
 if(!id(accountId)||!/^g-p-[a-f0-9]{32}$/.test(projectId??'')||unique.length>40||!unique.length||!unique.every(id))return {known:false,found:new Set()};
 const found=new Set(),titles=new Map(),targets=new Set(unique),seen=new Set();
 try{
  const runtime=inspectProviderRuntime(await client.runtime());
  if(!runtime.compatible||!runtime.ready)return {known:false,found};
  if(!(await client.accounts()).accounts?.some(a=>a.id===accountId&&a.profileId===accountId&&a.authorized===true&&a.state==='ready'))return {known:false,found};
  if(!(await client.projects(accountId)).projects?.some(p=>p.id===projectId))return {known:false,found};
  let cursor='0';
  for(let n=0;n<maxPages;n++){
   if(seen.has(cursor))break;
   seen.add(cursor);
   const page=await client.projectConversations(accountId,projectId,cursor);
   if(page?.projectId!==projectId||!Array.isArray(page.conversations))break;
   for(const c of page.conversations)if(c?.projectId===projectId&&targets.has(c.id)){
    const observed=title(c.title);
    if(found.has(c.id)&&titles.get(c.id)!==observed)titles.set(c.id,null);
    else if(!found.has(c.id))titles.set(c.id,observed);
    found.add(c.id);
   }
   if(found.size===targets.size||page.cursor===null)return {known:true,found,titles};
   if(typeof page.cursor!=='string'||!page.cursor)break;
   cursor=page.cursor;
  }
 }catch{}
 return {known:false,found};
}

export function createEmployeeBindingHealth({client,scopeFor,now=Date.now}){
 const inFlight=new Map(),cache=new Map();
 return async function check(projectKey,{members,chatRegistry}){
  const mapping=()=>chatRegistry.listProjects().find(m=>m.project_key===projectKey)?.provider_project_id;
  const selected=scopeFor(projectKey);
  const rows=members.list(projectKey).filter(m=>m.state!=='retired'&&m.session_key&&Number.isSafeInteger(m.generation));
  const pinned=m=>{
   const r=chatRegistry.get(projectKey,m.session_key),v=chatRegistry.verification(projectKey,m.session_key);
   return selected?.projectKey===projectKey&&selected.projectId===mapping()&&r?.member_id===m.id&&r.generation===m.generation&&v?.generation===m.generation&&v?.account_id===selected.accountId;
  };
  const targets=rows.filter(pinned).slice(0,40),key=JSON.stringify([projectKey,selected?.accountId,selected?.projectId,targets.map(x=>[x.id,x.session_key,x.generation])]);
  const empty={known:false,found:new Set()};
  let evidence=empty;
  if(client&&targets.length){
   const latest=cache.get(projectKey);
   if(latest?.key===key&&now()-latest.at<5000)evidence=latest.value;
   else{
    let pending=inFlight.get(key);
    if(!pending){pending=readProjectChatMembership(client,{...selected,chatIds:targets.map(m=>m.session_key)}).then(value=>{
     cache.set(projectKey,{key,at:now(),value});return value;
    }).finally(()=>inFlight.delete(key));inFlight.set(key,pending);}
    evidence=await pending;
   }
  }
  const targetIds=new Set(targets.map(m=>m.id));
  const result=rows.flatMap(m=>{
   let live;try{live=members.get(projectKey,m.id);}catch{return [];}
   if(live?.state==='retired'||live?.session_key!==m.session_key||live?.generation!==m.generation)return [];
   const valid=targetIds.has(m.id)&&pinned(live);
   const state=valid&&evidence.found.has(m.session_key)?'verified':valid&&evidence.known?'missing':'unverified';
   const desired=valid?title(chatRegistry.get(projectKey,live.session_key)?.desired_title):null;
   const observed=state==='verified'&&evidence.known?evidence.titles.get(live.session_key)??null:null;
   const titleState=desired&&observed?(desired===observed?'confirmed':'differs'):'unverified';
   return [{memberId:m.id,generation:m.generation,state,sessionTitle:{state:titleState,desired,observed}}];
  });
  return {projectKey,checkedAt:now(),members:result};
 };
}
