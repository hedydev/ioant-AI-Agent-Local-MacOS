#!/usr/bin/env node
// Explicit operator-run migration of one already registered project Agent.
import {spawn,execFile} from 'node:child_process';
import {promisify,isDeepStrictEqual} from 'node:util';
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {readPrivateJson} from '../stage2/workflow-capabilities.mjs';
import {projectBinding,inspectProjectWorkspace} from '../integrations/chatgpt-openclaw/project-binding.mjs';
import {configuredComputerModel} from '../integrations/chatgpt-openclaw/computer-model.mjs';

const CLI=join(homedir(),'.openclaw/bin/openclaw');
const CONFIG=join(homedir(),'.openclaw/openclaw.json');
const MODEL='ollama/qwen3-vl:4b-instruct';
const ROLE_NOTE='\n\n## Local visual execution\nUse the configured local Qwen3-VL model. Prefer semantic accessibility targets when available. For coordinate input, first obtain a fresh computer screenshot: use its displayFrameId and refWidth as documented by the tool. Aim at the target center, not its top-left corner or border. Convert any bounding box to its center first. Coordinates must be pixels in that returned bitmap, not raw normalized 0–1000 predictions. Scale normalized predictions using the actual image width and height. A saved image is not a live desktop reference frame. Verify the actual effect after each input.\n';
async function patch(value,flags=[]){
 return new Promise((ok,bad)=>{
  const child=spawn(CLI,['config','patch','--stdin',...flags],{stdio:['pipe','pipe','pipe'],shell:false});
  child.stdout.resume();child.stderr.resume();child.on('error',bad);
  child.on('close',code=>code===0?ok():bad(Error('native_config_patch_failed')));
  child.stdin.end(JSON.stringify(value));
 });
}
try{
 if(process.argv.length!==5||process.argv[2]!=='--project'||process.argv[4]!=='--apply')throw Error('explicit_project_and_apply_required');
 if(['OPENCLAW_PROFILE','OPENCLAW_CONFIG_PATH','OPENCLAW_STATE_DIR'].some(k=>process.env[k]))throw Error('custom_profile_not_supported');
 const binding=projectBinding(process.argv[3]);
 const before=await readPrivateJson(CONFIG),id=binding.agentId,agent=before.agents.entries[id];
 if(!configuredComputerModel(before,id)||await inspectProjectWorkspace(binding)!=='present_private')throw Error('existing_local_project_required');
 if(agent.model===MODEL)throw Error('already_configured_inspect_before_reapplying');
 if(agent.model!=='ollama/gemma4:26b-a4b')throw Error('prior_model_requires_review');
 const response=await fetch('http://127.0.0.1:11435/api/show',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({model:MODEL.slice(7)}),signal:AbortSignal.timeout(10000)});
 const installed=await response.json();
 if(!response.ok||!['vision','tools'].every(x=>installed.capabilities?.includes(x)))throw Error('local_vision_and_tools_required');
 const models=structuredClone(before.models.providers.ollama.models);
 if(models.some(m=>m.id===MODEL.slice(7)))throw Error('existing_model_metadata_requires_review');
 models.push({id:MODEL.slice(7),name:'Qwen3-VL 4B Instruct (local computer)',reasoning:false,
  input:['text','image'],contextWindow:32768,maxTokens:2048,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}});
 const allow=[...new Set([MODEL,...agent.modelPolicy?.allow??[]])];
 const value={models:{providers:{ollama:{models}}},agents:{entries:{[id]:{model:MODEL,modelPolicy:{allow}}}}};
 await patch(value,['--dry-run','--json']);
 const role=join(binding.workspace,'AGENTS.md'),st=await lstat(role);
 if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0)throw Error('private_role_required');
 const originalRole=await readFile(role,'utf8');
 if(originalRole.includes('## Local visual execution')||originalRole.length+ROLE_NOTE.length>agent.bootstrapMaxChars)throw Error('role_requires_review');
 const backup=join(homedir(),'.openclaw/backups','mcp-qwen-'+randomUUID());await mkdir(backup,{mode:0o700});
 await writeFile(join(backup,'openclaw.json'),await readFile(CONFIG),{mode:0o600,flag:'wx'});
 await writeFile(join(backup,'AGENTS.md'),originalRole,{mode:0o600,flag:'wx'});
 if(!isDeepStrictEqual(await readPrivateJson(CONFIG),before)||await readFile(role,'utf8')!==originalRole)throw Error('prewrite_state_changed');
 await patch(value);
 const expected=structuredClone(before);expected.models.providers.ollama.models=models;
 expected.agents.entries[id].model=MODEL;expected.agents.entries[id].modelPolicy={...agent.modelPolicy,allow};
 if(!isDeepStrictEqual(await readPrivateJson(CONFIG),expected))throw Error('configuration_readback_requires_review');
 await writeFile(role,originalRole+ROLE_NOTE,{mode:0o600});
 const live=JSON.parse((await promisify(execFile)(CLI,['gateway','call','config.get','--json'],{timeout:20000,maxBuffer:2**20})).stdout);
 const layers=['resolved','parsed','config','sourceConfig'].map(k=>live[k]).filter(Boolean);
 if(!layers.length||layers.some(c=>c.agents?.entries?.[id]?.model!==MODEL))throw Error('native_live_readback_pending');
 console.log(JSON.stringify({state:'applied',project:binding.projectKey,agent:id,model:MODEL,backup,liveLayers:layers.length,
  otherAgentsUnchanged:true,toolPolicyUnchanged:true,requiresMcpReadinessVerification:true}));
}catch(error){
 console.log(JSON.stringify({state:'blocked',reason:/^[a-z_]+$/.test(error.message)?error.message:'configuration_requires_review'}));process.exitCode=1;
}
