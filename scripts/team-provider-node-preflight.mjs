#!/usr/bin/env node
import {setTimeout} from 'node:timers/promises';
import {loadProviderNodeDirectory} from '../console/team-provider-node-config.mjs';

const usage='Usage: node scripts/team-provider-node-preflight.mjs --once | --poll <seconds> <checks>\nSet OPENCLAW_CHATDOCK_NODE_CATALOG to the owner-private node catalog.';
function options(args){
 if(args.length===1&&args[0]==='--once')return {checks:1,interval:0};
 if(args.length===3&&args[0]==='--poll'&&args.slice(1).every(x=>/^\d+$/.test(x))){
  const interval=Number(args[1]),checks=Number(args[2]);
  if(interval>=10&&interval<=300&&checks>=2&&checks<=30)return {checks,interval:1000*interval};
 }
 return null;
}
const plan=options(process.argv.slice(2));
if(!plan){console.error(usage);process.exitCode=2;}
else{
 const directory=loadProviderNodeDirectory(process.env.OPENCLAW_CHATDOCK_NODE_CATALOG);
 if(!directory){
  console.log(JSON.stringify({state:'unconfigured',readOnly:true,nodes:[]}));process.exitCode=2;
 }else{
  const cancel=new AbortController();const stop=()=>cancel.abort();
  process.once('SIGINT',stop);process.once('SIGTERM',stop);
  try{
   let last='',result;
   for(let i=0;i<plan.checks&&!cancel.signal.aborted;i++){
    result=await directory.snapshot();
    const fingerprint=JSON.stringify([result.state,result.nodes.map(x=>x.state)]);
    if(fingerprint!==last)console.log(JSON.stringify(result));
    if(result.state==='configuration_error')break;
    last=fingerprint;
    if(i+1<plan.checks)await setTimeout(plan.interval,undefined,{signal:cancel.signal});
   }
   if(result?.state==='configuration_error'||!result?.nodes?.length)process.exitCode=2;
   else if(result.nodes.some(n=>n.state!=='verified'))process.exitCode=1;
  }catch(error){if(error.name!=='AbortError')throw error;}
  finally{process.off('SIGINT',stop);process.off('SIGTERM',stop);}
 }
}
