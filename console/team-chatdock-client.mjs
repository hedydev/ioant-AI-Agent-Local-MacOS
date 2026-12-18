// ChatDock protocol 13 discovery. No browser credentials or mutation routes.
export function createChatDockClient({baseUrl='http://127.0.0.1:38473',token,fetchImpl=globalThis.fetch,timeoutMs=10000}={}){
 const base=new URL(baseUrl);
 if(base.protocol!=='http:'||!['127.0.0.1','[::1]'].includes(base.hostname)||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('chatdock_loopback_required');
 if(typeof token!=='string'||!token.trim()||/[\r\n]/.test(token))throw Error('chatdock_provider_token_required');
 if(!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>60000)throw Error('chatdock_invalid_timeout');
 async function read(path,query={}){
  const url=new URL('/v1/provider/'+path,base);
  for(const [key,value] of Object.entries(query)){if(typeof value!=='string'||!value||value.length>1024)throw Error('chatdock_invalid_query');url.searchParams.set(key,value);}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
   const response=await fetchImpl(url,{method:'GET',headers:{authorization:'Bearer '+token,accept:'application/json'},redirect:'error',signal:controller.signal});
   if(!response.ok)throw Error('chatdock_http_'+response.status);
   const reader=response.body?.getReader();if(!reader)throw Error('chatdock_empty_response');
   let size=0;const chunks=[];
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4*1024*1024){controller.abort();throw Error('chatdock_response_too_large');}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
   return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }finally{clearTimeout(timer);}
 }
 const segment=value=>{if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(value))throw Error('chatdock_invalid_identifier');return value;};
 return Object.freeze({
  runtime:()=>read('runtime'),
  conversation:(accountId,id)=>read('conversations/'+segment(id),{accountId}),
  activeJob:(accountId,id)=>read('conversations/'+segment(id)+'/active-job',{accountId}),
  job:(accountId,id)=>read('jobs/'+segment(id),{accountId}),
  jobByRequest:(accountId,requestId)=>read('jobs',{accountId,requestId}),
  catalog:accountId=>read('catalog',{accountId}),
  accounts:()=>read('accounts'),
  projects:accountId=>read('projects',{accountId}),
  projectConversations:(accountId,projectId,cursor)=>read('project-conversations',{accountId,projectId,...(cursor===undefined?{}:{cursor})})
 });
}
