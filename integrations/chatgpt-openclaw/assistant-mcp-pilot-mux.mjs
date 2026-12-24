#!/usr/bin/env node
// Transitional local-only pilot: preserve the exact existing registered
// OpenClaw server byte-for-byte and add only the opt-in proposal tools.
import {isAbsolute} from 'node:path';
import {lstatSync,realpathSync} from 'node:fs';
import {loadClientSdk,loadSdk} from './sdk.mjs';
import {createProposalTools} from './assistant-proposal-server.mjs';
async function main(){
 const [generic,root]=process.argv.slice(2);
 if(process.argv.length!==4||!isAbsolute(generic??'')||!lstatSync(generic).isFile()||realpathSync(generic)!==generic||!generic.endsWith('/integrations/chatgpt-openclaw/server.mjs'))throw Error('registered_server_path_required');
 const {Client,StdioClientTransport}=await loadClientSdk();
 const {Server,StdioServerTransport,ListToolsRequestSchema,CallToolRequestSchema}=await loadSdk();
 const primary=new Client({name:'black-relay-local-pilot',version:'0.1.0'});
 const transport=new StdioClientTransport({command:process.execPath,args:[generic,'--shared-projects','registered']});
 let proposals=null,closed=false,server;
 const close=async()=>{if(closed)return;closed=true;proposals?.close();await primary.close();await server?.close();};
 try{
  await primary.connect(transport);
  const catalog=await primary.listTools();
  if(catalog.nextCursor)throw Error('primary_catalog_pagination_unsupported');
  try{proposals=createProposalTools(root);}catch{process.stderr.write('Assistant proposal scope unavailable; existing MCP tools unchanged.\n');}
  if(proposals?.catalog.some(p=>catalog.tools.some(t=>t.name===p.name)))throw Error('assistant_catalog_collision');
  server=new Server(primary.getServerVersion()??{name:'ioant-openclaw-direct',version:'0.13.1'},{capabilities:{tools:{}},instructions:(primary.getInstructions()??'')+'\nUse openclaw_assistant_propose only when complex reasoning over supplied text genuinely needs CEO assistant help. Fixed Git/build/log operations continue through existing deterministic tools. A private owner grant may admit bounded text automatically, otherwise review is required. Poll openclaw_assistant_receipt for the same ID no faster than suggested; reported means an answer, not independent verification. Never resubmit or execute a proposal as a local Agent command.'});
  server.setRequestHandler(ListToolsRequestSchema,async()=>{const v=await primary.listTools();if(v.nextCursor||proposals?.catalog.some(p=>v.tools.some(t=>t.name===p.name)))throw Error('primary_catalog_changed');return {...v,tools:[...v.tools,...(proposals?.catalog??[])]};});
  server.setRequestHandler(CallToolRequestSchema,async r=>{
   if(proposals?.catalog.some(t=>t.name===r.params.name)){try{return {content:[{type:'text',text:JSON.stringify(await proposals.call(r.params.name,r.params.arguments??{}))}]};}catch{return {isError:true,content:[{type:'text',text:JSON.stringify({state:'blocked',reason:'assistant_proposal_denied_or_failed'})}]};}}
   return primary.callTool(r.params);
  });
  process.stdin.once('end',()=>void close());process.once('SIGTERM',()=>void close().finally(()=>process.exit(0)));process.once('SIGINT',()=>void close().finally(()=>process.exit(0)));
  await server.connect(new StdioServerTransport());
 }catch(e){await close();throw e;}
}
main().catch(()=>{process.stderr.write('MCP pilot startup refused.\n');process.exitCode=1;});
