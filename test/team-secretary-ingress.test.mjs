import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {openTeamService} from '../console/team-service.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
import {openTeamSecretaryIngress,writeSecretaryWorkerGrant} from '../console/team-secretary-ingress.mjs';
import {createTeamCommunicationTools} from '../console/team-communication-tools.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const req=(p,extras={})=>({requestKey:'secretary-fixture',action:'reason.text',taskRef:'project:'+p,summary:'Analyze a synthetic local fixture',inputDigest:sha('fixture'),...extras});
const worker=(root,p,verb,id,input)=>JSON.parse(execFileSync(process.execPath,['scripts/team-secretary-worker.mjs',verb,root,p,...(id?[id]:[])],{input:input?JSON.stringify(input):undefined,encoding:'utf8',stdio:['pipe','pipe','pipe']}));

test('real owner operator and separate CLI process share one private secretary queue',async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'br06-ingress-'))),data=join(root,'data'),path=join(data,'secretary');
 const denied=async()=>{throw Error('unexpected_execution');};
 const evidence=join(root,'evidence.txt');writeFileSync(evidence,'actual independent fixture evidence');
 let proof=false;
 const service=openTeamService({dataRoot:data,workspaceRoot:join(root,'workspace'),providers:new Map(),adapters:{
  resolveSession:denied,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:denied,buildContext:denied,health:denied,verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied,
  policy:async p=>({authorized:['lab','other'].includes(p),paused:true}),secretaryProjects:['lab'],
  verifySecretaryEvidence:async(_a,r)=>proof&&r.evidence_digest===sha(readFileSync(evidence))
 }});
 t.after(async()=>{await service.close();rmSync(root,{recursive:true,force:true});});
 const execute=createTeamOperator({service,authorize:async (p,s)=>p==='owner'&&s.projectKey==='lab'});
 const owner={action:'secretarySubmit',projectKey:'lab',request:req('lab')};
 await assert.rejects(execute('guest',owner),/operator_access_denied/);
 await assert.rejects(execute('owner',{...owner,worker:'dot-wow'}),/invalid_operator_action/);
 await assert.rejects(service.secretarySubmit('other',req('other')),/secretary_project_denied/);
 const {row}=await execute('owner',owner);
 const observed=worker(path,'lab','list');
 assert.equal(observed[0].id,row.id);
 const c=worker(path,'lab','claim',row.id,{expectedRevision:row.revision});
 assert.equal(c.row.state,'running');
 const r=worker(path,'lab','report',row.id,{expectedRevision:c.row.revision,claim:c.claim,summary:'Read independent fixture',evidenceDigest:sha(readFileSync(evidence))});
 assert.equal(r.state,'reported');
 assert.equal((await execute('owner',{action:'secretaryStatus',projectKey:'lab',id:row.id})).report,'Read independent fixture');
 const acceptance={action:'secretaryAccept',projectKey:'lab',id:row.id,expectedRevision:r.revision,evidenceDigest:r.evidence_digest};
 await assert.rejects(execute('owner',acceptance),/secretary_evidence_unverified/);
 proof=true;assert.equal((await execute('owner',acceptance)).state,'accepted');
 assert.throws(()=>worker(path,'other','list'),/secretary_worker_denied/);
 writeSecretaryWorkerGrant(path,[]);assert.throws(()=>worker(path,'lab','list'),/secretary_worker_denied/);
});

test('employee MCP communication tools expose a review request, not execution powers',async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'br06-tools-')));
 let generation=1;
 const members={get:(p,id)=>p==='lab'&&id==='lead'?{id,role:'lead',generation,session_key:'session',state:'idle'}:null};
 const tasks={get:()=>{throw Error('missing_task');}};
 const ingress=openTeamSecretaryIngress({root,projects:['lab'],policy:async p=>({authorized:p==='lab'}),members,tasks});
 t.after(()=>{ingress.close();rmSync(root,{recursive:true,force:true});});
 const opts={members,profiles:{get:()=>null},organization:{relationships:()=>({})},mailbox:{},authorizeProject:async p=>p==='lab',
 resolveIdentity:async principal=>principal==='verified'?{verified:true,projectKey:'lab',memberId:'lead',generation:1,sessionKey:'session'}:null};
 const old=createTeamCommunicationTools(opts);
 assert.equal(old.catalog().some(t=>t.name==='openclaw_team_secretary_request'),false);
 const tools=createTeamCommunicationTools({...opts,secretary:ingress});
 const request=req('lab');
 await assert.rejects(tools.call('openclaw_team_secretary_request',request,'guest'),/identity_unverified/);
 await assert.rejects(tools.call('openclaw_team_secretary_request',{...request,projectKey:'other'},'verified'),/invalid_communication_arguments/);
 await assert.rejects(tools.call('openclaw_team_secretary_request',req('lab',{action:'git.inspect'}),'verified'),/task_scope_denied/);
 const {row}=await tools.call('openclaw_team_secretary_request',request,'verified');
 assert.equal(row.state,'awaiting_review');assert.deepEqual(worker(root,'lab','list'),[]);
 const reviewed=await ingress.ownerReview('lab',row.id,{expectedRevision:row.revision,requestDigest:row.request_digest,approve:true});
 assert.equal(reviewed.state,'queued');
 assert.equal((await tools.call('openclaw_team_secretary_status',{id:row.id},'verified')).state,'queued');
 generation=2;await assert.rejects(tools.call('openclaw_team_secretary_status',{id:row.id},'verified'),/stale/);
});

test('global secretary dashboard lists only individually authorized projects and no worker authority',async()=>{
 const calls=[];const principal={kind:'local-console'};
 const service={listProjects:async()=>[{projectKey:'lab',label:'Lab'},{projectKey:'private',label:'Private'},{projectKey:'offline',label:'Offline'}],secretaryList:async p=>{calls.push(p);if(p==='offline')throw Error('private diagnostic');return {rows:[{id:'fixture',state:'awaiting_review'}]};}};
 const execute=createTeamOperator({service,authorize:async(p,s)=>p===principal&&s.action==='secretaryList'&&['lab','offline'].includes(s.projectKey)});
 await assert.rejects(execute({kind:'employee'},{action:'secretaryDashboard'}),/operator_access_denied/);
 await assert.rejects(execute(principal,{action:'secretaryDashboard',projectKey:'private'}),/operator_access_denied/);
 const result=await execute(principal,{action:'secretaryDashboard'});
 assert.deepEqual(calls,['lab','offline']);assert.deepEqual(result.projects,[{projectKey:'lab',label:'Lab',rows:[{id:'fixture',state:'awaiting_review'}]},{projectKey:'offline',label:'Offline',unavailable:true,rows:[]}]);
});

test('production text pilot requires actual bounded input tied to approved digest',async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'secretary-text-pilot-')));
 const ingress=openTeamSecretaryIngress({root,projects:['lab'],policy:async()=>({authorized:true}),members:{get:()=>null},tasks:{get:()=>null},requireBoundText:true});
 t.after(()=>{ingress.close();rmSync(root,{recursive:true,force:true});});
 await assert.rejects(ingress.ownerSubmit('lab',req('lab')),/scope_denied/);
 await assert.rejects(ingress.ownerSubmit('lab',req('lab',{inputText:'different'})),/digest_conflict/);
 await assert.rejects(ingress.ownerSubmit('lab',req('lab',{action:'reason.visual'})),/scope_denied/);
 const inputText='Bound synthetic diagnostics: three active jobs';
 await assert.rejects(ingress.ownerSubmit('lab',req('lab',{inputText,inputDigest:sha(inputText)})),/channel_disabled/);
 await ingress.ownerUpdateSettings('lab',{expectedRevision:0,teamEnabled:true,mcpEnabled:false});
 const {row}=await ingress.ownerSubmit('lab',req('lab',{inputText,inputDigest:sha(inputText)}));
 assert.equal(row.input_text,inputText);assert.equal(worker(root,'lab','list')[0].input_text,inputText);
});

test('team and MCP switches are independent and disable new claims while allowing in-flight receipts',async t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'secretary-switches-')));
 const identity={verified:true,projectKey:'lab',memberId:'lead',generation:1,sessionKey:'session'};
 const ingress=openTeamSecretaryIngress({root,projects:['lab'],policy:async()=>({authorized:true}),members:{get:()=>({id:'lead',role:'lead',generation:1,session_key:'session',state:'idle'})},tasks:{get:()=>null},requireBoundText:true});
 t.after(()=>{ingress.close();rmSync(root,{recursive:true,force:true});});
 const inputText='synthetic input',r=i=>req('lab',{requestKey:i,inputText,inputDigest:sha(inputText)});
 const flags=await ingress.ownerSettings('lab');assert.equal(flags.teamEnabled,false);assert.equal(flags.mcpEnabled,false);assert.equal(flags.workerState,'not_observed');
 await assert.rejects(ingress.employeeSubmit(identity,r('a')),/channel_disabled/);
 await assert.rejects(ingress.employeeSubmit(identity,r('m'),'mcp'),/channel_disabled/);
 await ingress.ownerUpdateSettings('lab',{expectedRevision:0,teamEnabled:false,mcpEnabled:true});
 await assert.rejects(ingress.employeeSubmit(identity,r('a')),/channel_disabled/);
 const {row}=await ingress.employeeSubmit(identity,r('m'),'mcp');assert.equal(row.channel,'mcp');
 await ingress.ownerReview('lab',row.id,{expectedRevision:row.revision,requestDigest:row.request_digest,approve:true});
 const observed=worker(root,'lab','list');assert.equal(observed[0].id,row.id);assert.equal((await ingress.ownerSettings('lab')).workerState,'recent');
 await ingress.ownerUpdateSettings('lab',{expectedRevision:1,teamEnabled:true,mcpEnabled:false});
 assert.deepEqual(worker(root,'lab','list'),[]);
 assert.throws(()=>worker(root,'lab','claim',row.id,{expectedRevision:observed[0].revision}),/channel_disabled/);
 const a=await ingress.ownerSubmit('lab',r('a'));const claim=worker(root,'lab','claim',a.row.id,{expectedRevision:a.row.revision});
 await ingress.ownerUpdateSettings('lab',{expectedRevision:2,teamEnabled:false,mcpEnabled:false});
 const receipt=worker(root,'lab','report',a.row.id,{expectedRevision:claim.row.revision,claim:claim.claim,summary:'Read only',evidenceDigest:sha(inputText)});assert.equal(receipt.state,'reported');
 assert.equal((await ingress.ownerSettings('lab')).counts.reported,1);assert.throws(()=>worker(root,'lab','claim',row.id,{expectedRevision:observed[0].revision}),/channel_disabled/);
});
