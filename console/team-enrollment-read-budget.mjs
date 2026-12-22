import {AsyncLocalStorage} from 'node:async_hooks';

// One owner readback only. Cache project discovery, not Chat membership,
// account readiness, write authority, receipts, or the resulting ACK.
export function createEnrollmentReadBudget({now=()=>performance.now(),ttlMs=8000}={}){
 const context=new AsyncLocalStorage();
 return {
  run(operation){return context.run(new Map(),operation);},
  client(projectKey,pin,client){
   const values=context.getStore();
   if(!values)return client;
   const expected=pin.accountId,cacheKey=JSON.stringify([projectKey,pin.projectId,pin.nodeId,pin.profileId,expected]);
   return {...client,projects(account){
    if(account!==expected)return client.projects(account);
    const observed=values.get(cacheKey);
    if(observed&&(observed.at===null||now()-observed.at<ttlMs))return observed.result;
    const entry={at:null,result:null};
    entry.result=Promise.resolve().then(()=>client.projects(account)).then(value=>{entry.at=now();return value;},error=>{
     if(values.get(cacheKey)===entry)values.delete(cacheKey);
     throw error;
    });
    values.set(cacheKey,entry);
    return entry.result;
   }};
  }
 };
}
