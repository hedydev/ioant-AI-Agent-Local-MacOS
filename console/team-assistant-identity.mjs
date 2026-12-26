// Owner-local, opt-in, minimal read grant for one exact Dot binding.
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const safeName=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&[...s].length<=64&&Buffer.byteLength(s)<=256&&!/[\p{Cc}\p{Cf}\uFFF9-\uFFFB]/u.test(s);
const plain=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function createAssistantIdentityReader({port,token,profileId,generation,fetchImpl=globalThis.fetch}={}){
 if(!Number.isSafeInteger(port)||port<1024||port>65535||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||!uuid(profileId)||!uuid(generation))return async()=>null;
 const url='http://127.0.0.1:'+port+'/v1/provider/dot-identity';
 return async()=>{
  try{
   const started=performance.now(),r=await fetchImpl(url,{headers:{authorization:'Bearer '+token,accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(1200)});
   if(!r.ok)return null;
   const reader=r.body?.getReader();if(!reader)return null;let n=0;const chunks=[];
   try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>2048){await reader.cancel();return null;}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
   const body=JSON.parse(Buffer.concat(chunks).toString('utf8')),i=body?.identity;
   if(!plain(body,['identity','serverNow'])||!plain(i,['profileId','generation','displayName','observedAt'])||i.profileId!==profileId||i.generation!==generation||!safeName(i.displayName)||!Number.isSafeInteger(body.serverNow)||!Number.isSafeInteger(i.observedAt))return null;
   const ageMs=body.serverNow-i.observedAt+Math.max(0,performance.now()-started);
   if(i.observedAt<=0||body.serverNow<i.observedAt||ageMs>=15000)return null;
   return {displayName:i.displayName,ageMs:Math.ceil(ageMs)};
  }catch{return null;}
 };
}
