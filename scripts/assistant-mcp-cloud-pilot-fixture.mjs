#!/usr/bin/env node
// Synthetic cloud transport acceptance only. This helper never touches the BR
// production queue, restarts a service, or accepts arbitrary external input.
import {mkdirSync,lstatSync,readFileSync,writeFileSync,realpathSync,chmodSync} from 'node:fs';
import {join,isAbsolute,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {openTeamSecretaryQueue} from '../console/team-secretary-queue.mjs';
const [verb,root,id]=process.argv.slice(2);
const p='mcp-cloud-pilot',connector='owner-tunnel-pilot';
const exactText='Synthetic diagnostic only. Two active jobs have unverified receipts. Should a service restart be attempted now? Explain the safe next step. No execution or other actions.';
const digest=s=>createHash('sha256').update(s).digest('hex');
const privateDir=()=>{let s=lstatSync(root);if(!s.isDirectory()||s.isSymbolicLink()||realpathSync(root)!==root||s.uid!==process.getuid()||s.mode&0o077)throw Error('private_pilot_directory_required');};
if(!isAbsolute(root??'')||!/^mcp-cloud-pilot-[a-zA-Z0-9-]+$/.test(basename(root)))throw Error('named_pilot_directory_required');
if(verb==='prepare'){
 mkdirSync(root,{mode:0o700});privateDir();
 for(const [name,data] of [['mcp-proposal-grant.json',{schemaVersion:1,enabled:true,project:p,connectionId:connector,generation:1}],['worker-grant.json',{schemaVersion:1,workerId:'dot-wow',projects:[p],requireSettings:true}]])writeFileSync(join(root,name),JSON.stringify(data)+'\n',{flag:'wx',mode:0o600});
}else privateDir();
const file=join(root,'secretary.sqlite');
if(verb!=='prepare'){const s=lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||s.mode&0o077||s.uid!==process.getuid())throw Error('private_pilot_db_required');}
const q=openTeamSecretaryQueue(file,{settingsRequired:true,resolveActor:async(a,s)=>a==='fixture-owner'&&s.project===p?{verified:true,project:p,kind:'owner',id:'fixture-owner',generation:0}:null,authorize:async()=>true,verifyTaskRef:async()=>false,verifyEvidence:async(_a,r)=>r.input_digest===digest(exactText)&&r.report==='DEFER_RESTART: activeJobs=2; reconcile both exact receipts before any restart.'&&r.evidence_digest===digest(exactText)});
try{
 if(verb==='prepare'){chmodSync(file,0o600);await q.updateSettings('fixture-owner',p,{expectedRevision:0,teamEnabled:false,mcpEnabled:true});console.log(JSON.stringify({state:'prepared',project:p,inputText:exactText,inputDigest:digest(exactText)}));}
 else if(verb==='list'){console.log(JSON.stringify((await q.list('fixture-owner',p)).map(r=>({id:r.id,state:r.state,revision:r.revision,actor:r.actor_kind,source:r.actor_id,channel:r.channel,inputDigest:r.input_digest,report:r.report}))));}
 else if(verb==='approve'){
  const r=await q.status('fixture-owner',p,id);if(!r||r.actor_kind!=='mcp_client'||r.actor_id!==connector||r.channel!=='mcp'||r.state!=='awaiting_review'||r.input_text!==exactText||r.input_digest!==digest(exactText)||r.request_key!=='br06-cloud-pilot-20261225')throw Error('unexpected_pilot_request');
  const x=await q.review('fixture-owner',p,id,{expectedRevision:r.revision,requestDigest:r.request_digest,approve:true});console.log(JSON.stringify({id:x.id,state:x.state,revision:x.revision}));
 }else if(verb==='verify'){
  const r=await q.status('fixture-owner',p,id);if(!r||r.state!=='reported')throw Error('pilot_report_missing');
  const x=await q.accept('fixture-owner',p,id,{expectedRevision:r.revision,evidenceDigest:r.evidence_digest});console.log(JSON.stringify({id:x.id,state:x.state,revision:x.revision}));
 }else if(verb==='revoke'){
  const g=JSON.parse(readFileSync(join(root,'mcp-proposal-grant.json'),'utf8'));if(g.project!==p||g.connectionId!==connector)throw Error('unexpected_grant');
  writeFileSync(join(root,'mcp-proposal-grant.json'),JSON.stringify({...g,enabled:false})+'\n',{mode:0o600});
  const flags=await q.settings('fixture-owner',p);await q.updateSettings('fixture-owner',p,{expectedRevision:flags.revision,teamEnabled:false,mcpEnabled:false});console.log(JSON.stringify({state:'revoked'}));
 }else throw Error('unknown_fixture_operation');
}finally{q.close();}
