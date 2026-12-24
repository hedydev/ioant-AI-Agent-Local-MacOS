import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,chmodSync,writeFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {loadClientSdk} from '../integrations/chatgpt-openclaw/sdk.mjs';
import {openTeamSecretaryQueue} from '../console/team-secretary-queue.mjs';
import {createProposalTools} from '../integrations/chatgpt-openclaw/assistant-proposal-server.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const fixture=t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'br-assistant-mcp-')));chmodSync(root,0o700);
 const file=join(root,'secretary.sqlite'),grant=join(root,'mcp-proposal-grant.json'),p='qa-project';
 const q=openTeamSecretaryQueue(file,{settingsRequired:true,resolveActor:async(s,{project})=>project===p&&['owner','secretary'].includes(s)?{verified:true,project:p,kind:s,id:s,generation:0}:null,authorize:async()=>true,verifyTaskRef:async()=>true,verifyEvidence:async(_a,r)=>r.evidence_digest===hash('fixture independent evidence')});chmodSync(file,0o600);
 const write=(connectionId='test-client',enabled=true,autoQueueText)=>writeFileSync(grant,JSON.stringify({schemaVersion:1,enabled,project:p,connectionId,generation:1,...(autoQueueText===undefined?{}:{autoQueueText})}),{mode:0o600});write();t.after(()=>{q.close();rmSync(root,{recursive:true,force:true});});return{root,p,q,write};
};
test('real SDK MCP protocol: scoped proposal → exact owner review → assistant claim/report → original receipt',async t=>{
 const f=fixture(t);await f.q.updateSettings('owner',f.p,{expectedRevision:0,teamEnabled:false,mcpEnabled:true});
 const {Client,StdioClientTransport}=await loadClientSdk();
 const tr=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('../integrations/chatgpt-openclaw/assistant-proposal-server.mjs',import.meta.url)),f.root]});
 const c=new Client({name:'real-protocol-test',version:'1.0.0'});await c.connect(tr);try{
  assert.deepEqual((await c.listTools()).tools.map(x=>x.name),['openclaw_assistant_propose','openclaw_assistant_receipt']);
  const call=async(name,args)=>{const v=await c.callTool({name,arguments:args});return{error:v.isError===true,data:JSON.parse(v.content[0].text)};};
  const req={request_key:'qa-restart-one',summary:'Assess whether a synthetic service may restart',input_text:'Synthetic fixture: two active jobs, service restart would interrupt them. Recommend safe action; do not execute.'};
  const result=await call('openclaw_assistant_propose',req);assert.equal(result.error,false);const x=result.data;
  assert.equal(x.state,'awaiting_review');assert.equal(x.project,f.p);assert.equal(x.channel,'mcp');assert.equal(x.inputDigest,hash(req.input_text));assert.equal(x.verified,false);
  assert.equal((await call('openclaw_assistant_propose',req)).data.id,x.id);assert.equal((await call('openclaw_assistant_propose',{...req,input_text:'changed'})).error,true);
  assert.equal((await call('openclaw_assistant_propose',{...req,project:'other'})).error,true);assert.equal((await call('openclaw_project_execute',{})).error,true);
  assert.deepEqual(await f.q.list('secretary',f.p),[]);const row=await f.q.status('owner',f.p,x.id);assert.equal(row.actor_kind,'mcp_client');assert.equal(row.actor_id,'test-client');
  await f.q.review('owner',f.p,x.id,{expectedRevision:1,requestDigest:row.request_digest,approve:true});
  const claim=await f.q.claim('secretary',f.p,x.id,{expectedRevision:2});assert.equal(claim.row.input_text,req.input_text);
  const y=await f.q.report('secretary',f.p,x.id,{expectedRevision:3,claim:claim.claim,summary:'DEFER_RESTART: activeJobs=2',evidenceDigest:hash('fixture independent evidence')});
  const unverified=(await call('openclaw_assistant_receipt',{id:x.id})).data;assert.equal(unverified.state,'reported');assert.equal(unverified.verified,false);assert.equal(unverified.report,'DEFER_RESTART: activeJobs=2');assert.equal(unverified.input_text,undefined);
  await f.q.accept('owner',f.p,x.id,{expectedRevision:y.revision,evidenceDigest:y.evidence_digest});const accepted=(await call('openclaw_assistant_receipt',{id:x.id})).data;assert.equal(accepted.state,'accepted');assert.equal(accepted.verified,true);assert.equal(accepted.revision,5);
  f.write('test-client',false);assert.equal((await call('openclaw_assistant_receipt',{id:x.id})).error,true);
 }finally{await c.close();}
});
test('separate clients cannot read other receipts; disabled MCP and invalid grant fail closed',async t=>{
 const f=fixture(t),a=createProposalTools(f.root);t.after(()=>a.close());const req={request_key:'qa',summary:'test',input_text:'text'};
 await assert.rejects(a.call('openclaw_assistant_propose',req),/channel_disabled/);
 await f.q.updateSettings('owner',f.p,{expectedRevision:0,teamEnabled:false,mcpEnabled:true});const x=await a.call('openclaw_assistant_propose',req);
 f.write('other-client');const b=createProposalTools(f.root);t.after(()=>b.close());assert.deepEqual(await b.call('openclaw_assistant_receipt',{id:x.id}),{state:'not_found'});await assert.rejects(a.call('openclaw_assistant_receipt',{id:x.id}),/revoked/);
 f.write('other-client',false);assert.throws(()=>createProposalTools(f.root),/not_enrolled/);
});

test('actual shared server preserves generic tools and advertises proposals only with opt-in',async t=>{
 const f=fixture(t); await f.q.updateSettings('owner',f.p,{expectedRevision:0,teamEnabled:false,mcpEnabled:true});
 const {Client,StdioClientTransport}=await loadClientSdk();
 const shared=new URL('../integrations/chatgpt-openclaw/server.mjs',import.meta.url).href;
 const proposals=new URL('../integrations/chatgpt-openclaw/assistant-proposal-server.mjs',import.meta.url).href;
 for(const enabled of [false,true]){
  const code=`import {serve} from ${JSON.stringify(shared)}; import {createProposalTools} from ${JSON.stringify(proposals)}; const b={projectKey:'qa-project',agentId:'synthetic'};await serve(b,{shared:true,bindings:[b]},{assistantProposals:${enabled?'createProposalTools('+JSON.stringify(f.root)+')':'null'}});`;
  const tr=new StdioClientTransport({command:process.execPath,args:['--input-type=module','-e',code]});const c=new Client({name:'shared-qa',version:'1.0.0'});
  await c.connect(tr);try{const names=(await c.listTools()).tools.map(x=>x.name);assert.ok(names.includes('openclaw_project_execute'));assert.ok(names.includes('openclaw_projects'));assert.equal(names.includes('openclaw_assistant_propose'),enabled);assert.equal(names.includes('openclaw_assistant_receipt'),enabled);
   if(enabled){const r=await c.callTool({name:'openclaw_assistant_propose',arguments:{request_key:'shared-qa',summary:'Read-only diagnostic',input_text:'No active jobs; explain what would need verification before restart. No execution.'}});assert.notEqual(r.isError,true);const v=JSON.parse(r.content[0].text);assert.equal(v.state,'awaiting_review');assert.equal(v.project,f.p);}
  }finally{await c.close();}
 }
});

test('pilot mux retains exact generic tool schemas and adds only two scoped proposals',async t=>{
 const f=fixture(t);await f.q.updateSettings('owner',f.p,{expectedRevision:0,teamEnabled:false,mcpEnabled:true});
 const generic=process.env.BR_MCP_PILOT_PRIMARY??fileURLToPath(new URL('../integrations/chatgpt-openclaw/server.mjs',import.meta.url));
 const mux=fileURLToPath(new URL('../integrations/chatgpt-openclaw/assistant-mcp-pilot-mux.mjs',import.meta.url));
 const {Client,StdioClientTransport}=await loadClientSdk();
 const make=async args=>{const c=new Client({name:'pilot-schema-qa',version:'1.0.0'});await c.connect(new StdioClientTransport({command:process.execPath,args}));return c;};
 const primary=await make([generic,'--shared-projects','registered']);let initial;
 try{initial=(await primary.listTools()).tools;}finally{await primary.close();}
 const c=await make([mux,generic,f.root]);try{
  const listed=(await c.listTools()).tools;assert.deepEqual(listed.slice(0,initial.length),initial);assert.deepEqual(listed.slice(initial.length).map(t=>t.name),['openclaw_assistant_propose','openclaw_assistant_receipt']);
  const r=await c.callTool({name:'openclaw_assistant_propose',arguments:{request_key:'mux-qa',summary:'Synthetic reasoning',input_text:'Only assess whether to defer restart; no action.'}});assert.notEqual(r.isError,true);assert.equal(JSON.parse(r.content[0].text).state,'awaiting_review');
  const g=await c.callTool({name:'openclaw_projects',arguments:{}});assert.notEqual(g.isError,true);assert.equal(JSON.parse(g.content[0].text).state,'registered_projects');
 }finally{await c.close();}
});


test('explicit local auto-text grant queues only bounded analysis; caps backlog and claims',async t=>{
 const f=fixture(t);await f.q.updateSettings('owner',f.p,{expectedRevision:0,teamEnabled:false,mcpEnabled:true});f.write('test-client',true,true);const a=createProposalTools(f.root);t.after(()=>a.close());
 const req={request_key:'auto-01',summary:'Analyze supplied text only',input_text:'Synthetic data with no operational authority.'};
 const first=await a.call('openclaw_assistant_propose',req);assert.equal(first.state,'queued');assert.equal(first.verified,false);assert.equal((await a.call('openclaw_assistant_propose',req)).id,first.id);
 await assert.rejects(a.call('openclaw_assistant_propose',{...req,autoQueueText:true}),/unsupported/);
 const second=await a.call('openclaw_assistant_propose',{...req,request_key:'auto-02'});
 const claim=await f.q.claim('secretary',f.p,first.id,{expectedRevision:1});assert.equal(claim.row.state,'running');await assert.rejects(f.q.claim('secretary',f.p,second.id,{expectedRevision:1}),/worker_busy/);
 for(let i=3;i<=20;i++)await a.call('openclaw_assistant_propose',{...req,request_key:'auto-'+i});await assert.rejects(a.call('openclaw_assistant_propose',{...req,request_key:'auto-21'}),/queue_full/);assert.equal((await a.call('openclaw_assistant_propose',req)).id,first.id);
 await f.q.updateSettings('owner',f.p,{expectedRevision:1,teamEnabled:false,mcpEnabled:false});await assert.rejects(a.call('openclaw_assistant_propose',{...req,request_key:'auto-22'}),/channel_disabled/);
 const report=await f.q.report('secretary',f.p,first.id,{expectedRevision:2,claim:claim.claim,summary:'Analysis only; no execution.',evidenceDigest:hash('fixture independent evidence')});assert.equal(report.state,'reported');assert.equal((await a.call('openclaw_assistant_receipt',{id:first.id})).verified,false);
});
