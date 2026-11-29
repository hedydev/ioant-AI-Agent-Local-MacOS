// The MCP caller cannot choose a model. Resolve only an explicitly configured,
// known local model on the existing owner-operated loopback Ollama endpoint.
export const LEGACY_COMPUTER_MODEL='ollama/gemma4:26b-a4b';
export const COMPUTER_MODELS=Object.freeze([LEGACY_COMPUTER_MODEL,'ollama/qwen3-vl:4b-instruct']);
const primary=x=>typeof x==='string'?x:x?.primary;
const noFallback=x=>!x||typeof x==='string'||
 (typeof x==='object'&&(!Object.hasOwn(x,'fallbacks')||
  Array.isArray(x.fallbacks)&&x.fallbacks.length===0));

export function configuredComputerModel(config,agentId){
 const a=config?.agents?.entries?.[agentId],p=config?.models?.providers?.ollama;
 const id=primary(a?.model);
 return COMPUTER_MODELS.includes(id)&&noFallback(a?.model)&&
  noFallback(config?.agents?.defaults?.model)&&p?.baseUrl==='http://127.0.0.1:11435'&&
  p?.api==='ollama'?id:null;
}
export function expectedComputerReceiptModel(model){
 return COMPUTER_MODELS.includes(model)?{provider:'ollama',model:model.slice('ollama/'.length)}:null;
}
