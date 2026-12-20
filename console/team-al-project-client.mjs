export function createTeamAlProjectClient({baseUrl,token,fetchImpl=globalThis.fetch}){
 const base=new URL(baseUrl);
 if(base.protocol!=='http:'||base.hostname!=='127.0.0.1'||!base.port||base.username||base.password||
    base.pathname!=='/'||base.search||base.hash||typeof token!=='string'||token.length<20||/[\r\n]/.test(token))
  throw Error('team_al_provider_scope_invalid');
 async function fetchJson(route,body){
  const r=await fetchImpl(new URL(route,base),{
   method:body===undefined?'GET':'POST',redirect:'error',
   headers:{authorization:'Bearer '+token,...(body===undefined?{}:{'content-type':'application/json'})},
   body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(body===undefined?6000:90000),
  });
  const value=await r.json();
  if(!r.ok){const code=value?.code;throw Error(typeof code==='string'&&/^[a-z0-9_]{1,80}$/i.test(code)?code:'team_al_provider_unavailable');}
  return value;
 }
 return {
  async ready(){
   try{const status=await fetchJson('/ready');return status.ready===true&&status.projectOnly===true&&status.protocol==='al-project-provision-v1';}
   catch{return false;}
  },
  async create({requestId,name}){return (await fetchJson('/v1/provider/al-projects',{requestId,name})).receipt;},
 };
}
