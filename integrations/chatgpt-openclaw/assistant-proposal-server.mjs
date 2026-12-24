#!/usr/bin/env node
// A dedicated, proposal-only MCP connection. Never identifies a Chat as an
// employee on the basis of model-provided metadata; never exposes owner tools.
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {createHash} from 'node:crypto';
import {openTeamSecretaryQueue} from '../../console/team-secretary-queue.mjs';
import {loadSdk} from './sdk.mjs';
const key=/^[A-Za-z0-9_-]{1,128}$/;
const requestKey=/^[A-Za-z0-9_.:-]{1,128}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const hash=s=>createHash('sha256').update(s).digest('hex');
const exact=(a,keys)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===keys.length&&keys.every(k=>Object.hasOwn(a,k));
function privatePath(path,dir=false){
 const st=lstatSync(path);if(!isAbsolute(path)||st.isSymbolicLink()||realpathSync(path)!==path||st.uid!==process.getuid()||st.mode&0o077||!(dir?st.isDirectory():st.isFile()))throw Error('private_assistant_connection_required');return path;
}
function readGrant(root){
 const g=JSON.parse(readFileSync(privatePath(join(root,'mcp-proposal-grant.json')),'utf8'));
 if((!exact(g,['schemaVersion','enabled','project','connectionId','generation'])&&!exact(g,['schemaVersion','enabled','project','connectionId','generation','autoQueueText']))||(Object.hasOwn(g,'autoQueueText')&&typeof g.autoQueueText!=='boolean')||g.schemaVersion!==1||g.enabled!==true||typeof g.project!=='string'||!key.test(g.project)||typeof g.connectionId!=='string'||!key.test(g.connectionId)||!Number.isSafeInteger(g.generation)||g.generation<1)throw Error('assistant_connection_not_enrolled');
 return g;
}
export function createProposalTools(root){
 privatePath(root,true);const original=readGrant(root),db=privatePath(join(root,'secretary.sqlite')),principal=Symbol('dedicated-mcp-transport');
 const current=()=>{try{return JSON.stringify(readGrant(root))===JSON.stringify(original);}catch{return false;}};
 const q=openTeamSecretaryQueue(db,{settingsRequired:true,
  resolveActor:async (p,s)=>p===principal&&s.project===original.project&&current()?{verified:true,project:original.project,kind:'mcp_client',id:original.connectionId,generation:original.generation}:null,
  authorize:async(a,{operation})=>current()&&a.kind==='mcp_client'&&['submit','status'].includes(operation),
  allowAutomaticMcpText:async(a,r)=>current()&&original.autoQueueText===true&&a.kind==='mcp_client'&&a.project===original.project&&a.id===original.connectionId&&r.action==='reason.text',
  verifyTaskRef:async(a,r)=>r.action==='reason.text'&&r.taskRef==='project:'+a.project&&typeof r.inputText==='string',verifyEvidence:async()=>false});
 const catalog=[{name:'openclaw_assistant_propose',description:'Submit a bounded text-only reasoning proposal to the CEO assistant for the configured project. Only an explicit local owner grant may queue bounded text analysis automatically; otherwise owner review is required. Does not execute code or grant tool permissions. Use for reasoning on supplied text, not OS actions, financial actions, or ordinary deterministic Git/build/log tasks. Poll the returned receipt ID; do not resubmit. Reuse the exact request_key after an uncertain response.',inputSchema:{type:'object',additionalProperties:false,properties:{request_key:{type:'string',maxLength:128},summary:{type:'string',minLength:1,maxLength:1500},input_text:{type:'string',minLength:1,maxLength:8000}},required:['request_key','summary','input_text']},annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}},{name:'openclaw_assistant_receipt',description:'Read only the receipt for this connection’s own proposal. Reported means the assistant answered but independent verification is pending. No other project or chat can be selected.',inputSchema:{type:'object',additionalProperties:false,properties:{id:{type:'string',pattern:uuid.source}},required:['id']},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}}];
 const filtered=r=>r?{id:r.id,project:r.project,channel:r.channel,source:'dedicated_mcp_connection',revision:r.revision,state:r.state,createdAt:new Date(r.created_at).toISOString(),updatedAt:new Date(r.updated_at).toISOString(),pollAfterSeconds:r.state==='awaiting_review'?300:r.state==='queued'?300:r.state==='running'?60:null,inputDigest:r.input_digest,report:['reported','accepted','uncertain'].includes(r.state)?r.report:null,verified:r.state==='accepted'}:null;
 return {catalog,async call(name,args){if(!current())throw Error('assistant_connection_revoked');
  if(name==='openclaw_assistant_propose'&&exact(args,['request_key','summary','input_text'])&&typeof args.request_key==='string'&&requestKey.test(args.request_key)&&typeof args.summary==='string'&&args.summary.length<=1500&&typeof args.input_text==='string'&&args.input_text.length<=8000){
   const {row,created}=await q.submit(principal,original.project,{requestKey:args.request_key,action:'reason.text',taskRef:'project:'+original.project,summary:args.summary,inputText:args.input_text,inputDigest:hash(args.input_text)},{channel:'mcp'});return {...filtered(row),created};}
  if(name==='openclaw_assistant_receipt'&&exact(args,['id'])&&typeof args.id==='string'&&uuid.test(args.id))return filtered(await q.status(principal,original.project,args.id))??{state:'not_found'};
  throw Error('assistant_unsupported_tool_or_arguments');},close:()=>q.close()};
}
async function main(){
 if(process.argv.length!==3)throw Error('private_queue_path_required');
 const tools=createProposalTools(process.argv[2]);
 const {Server,StdioServerTransport,ListToolsRequestSchema,CallToolRequestSchema}=await loadSdk();
 const server=new Server({name:'black-relay-assistant-proposals',version:'0.1.0'},{capabilities:{tools:{}}});
 server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:tools.catalog}));
 server.setRequestHandler(CallToolRequestSchema,async r=>{try{return {content:[{type:'text',text:JSON.stringify(await tools.call(r.params.name,r.params.arguments??{}))}]};}catch(e){return {isError:true,content:[{type:'text',text:JSON.stringify({state:'blocked',reason:/^(?:assistant|secretary)_[a-z_]+$/.test(e.message)?e.message:'assistant_request_failed'})}]};}});
 await server.connect(new StdioServerTransport());process.stdin.once('end',()=>{tools.close();void server.close();});
}
import {fileURLToPath} from 'node:url';
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(()=>{process.stderr.write('Dedicated proposal MCP unavailable.\n');process.exitCode=1;});
