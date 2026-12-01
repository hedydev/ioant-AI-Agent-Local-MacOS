// Read-only status for the configured local engine, using the existing /api/ps probe.
// Loaded models do not establish that an inference request is currently running.
import {modelResidency} from '../integrations/chatgpt-openclaw/model-residency.mjs';
export async function taskMonitorOllama({residency=modelResidency}={}){
 try{
  const result=await residency();
  if(result?.state!=='observed'||!Array.isArray(result.models))throw Error('unavailable');
  const models=result.models;
  const bytes=models.reduce((sum,m)=>Number.isSafeInteger(m.residentBytes)&&m.residentBytes>=0?sum+m.residentBytes:NaN,0);
  return {state:models.length?'loaded':'ready',modelCount:models.length,
   modelNames:models.slice(0,3).map(m=>m.name).filter(n=>typeof n==='string'&&/^[a-zA-Z0-9_.:/-]{1,100}$/.test(n)),
   residentBytes:Number.isSafeInteger(bytes)?bytes:null,memoryScope:'loaded_models',modelInferenceInvoked:false};
 }catch{return {state:'unavailable',modelCount:null,modelNames:[],residentBytes:null,memoryScope:'loaded_models',modelInferenceInvoked:false};}
}
