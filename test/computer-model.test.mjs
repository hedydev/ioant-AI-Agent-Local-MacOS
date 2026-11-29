import test from 'node:test';
import assert from 'node:assert/strict';
import {configuredComputerModel} from '../integrations/chatgpt-openclaw/computer-model.mjs';
import {performComputerTask} from '../integrations/chatgpt-openclaw/computer-agent.mjs';
import {interpretAgentResult} from '../integrations/chatgpt-openclaw/agent-result.mjs';
import {directAgentPolicy} from '../integrations/chatgpt-openclaw/agent.mjs';
const binding={agentId:'test',projectKey:'test'};
const config=()=>({agents:{entries:{test:{model:'ollama/qwen3-vl:4b-instruct'}}},
 models:{providers:{ollama:{baseUrl:'http://127.0.0.1:11435',api:'ollama'}}}});
const reply=()=>({state:'reply',data:{status:'ok',result:{payloads:[{text:'Observed target'}],
 meta:{agentMeta:{provider:'ollama',model:'qwen3-vl:4b-instruct',terminalReceipt:{
  effective:{provider:'ollama',model:'qwen3-vl:4b-instruct'},rerouted:false,successfulToolNames:['computer']}}}}}});
const ctx={operationId:'qwen_local_probe_001',binding,expectedModel:'ollama/qwen3-vl:4b-instruct'};

test('new computer model remains local and pinned, and never converts a no-tools advisor',()=>{
 assert.equal(configuredComputerModel(config(),'test'),'ollama/qwen3-vl:4b-instruct');
 assert.equal(directAgentPolicy(config(),'test'),false);
 for(const mutate of [c=>c.models.providers.ollama.baseUrl='https://example.com',
  c=>c.models.providers.ollama.api='openai-completions',
  c=>c.agents.entries.test.model='ollama/unknown',
  c=>c.agents.entries.test.model={primary:'ollama/qwen3-vl:4b-instruct',fallbacks:['openai/cloud']},
  c=>c.agents.defaults={model:{primary:'ollama/local',fallbacks:['openai/cloud']}}]){
  const c=config();mutate(c);assert.equal(configuredComputerModel(c,'test'),null);
 }
});
test('execution pins configured Qwen and accepts only the matching native receipt',async()=>{
 let calls=0;
 const out=await performComputerTask({operation_id:ctx.operationId,conversation_key:'qwen_local_chat_001',message:'Read only'},
  {binding,load:async()=>config(),call:async(args)=>{
   calls++;assert.equal(args[args.indexOf('--model')+1],'ollama/qwen3-vl:4b-instruct');return reply();
  }});
 assert.equal(calls,1);assert.equal(out.result.state,'returned');
 assert.equal(out.result.model,'qwen3-vl:4b-instruct');assert.equal(out.result.computerToolSucceeded,true);
 assert.equal(out.result.effectIndependentlyVerified,false);
});
test('model changes or reroutes cannot be reported as a successful Qwen execution',()=>{
 for(const mutate of [r=>r.data.result.meta.agentMeta.model='gemma4:26b-a4b',
  r=>r.data.result.meta.agentMeta.provider='cloud',
  r=>r.data.result.meta.agentMeta.terminalReceipt.effective.model='gemma4:26b-a4b',
  r=>r.data.result.meta.agentMeta.terminalReceipt.rerouted=true]){
  const r=reply();mutate(r);assert.equal(interpretAgentResult(r,ctx).reason,'agent_model_policy_unverified');
 }
 assert.equal(interpretAgentResult(reply(),{...ctx,expectedModel:undefined}).reason,'agent_model_policy_unverified');
});
test('invalid configuration stops before model invocation and settles its lane',async()=>{
 let calls=0;const c=config();c.agents.entries.test.model='external/other';
 const out=await performComputerTask({operation_id:ctx.operationId,conversation_key:'qwen_local_chat_001',message:'Read only'},
  {binding,load:async()=>c,call:async()=>{calls++;}});
 assert.equal(calls,0);assert.equal(out.terminal,true);assert.equal(out.result.modelInferenceInvoked,false);
});
