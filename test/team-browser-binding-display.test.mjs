import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,stat,rm,writeFile,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {projectBrowserBindingRows,startBrowserBindingPublisher,readBrowserBindingConfig} from '../console/team-browser-binding-display.mjs';

const p='g-p-'+'a'.repeat(32),chat='11111111-2222-4333-8444-555555555555';
const profile='22222222-3333-4444-8555-666666666666';
const m={id:'fixture',generation:3,session_key:chat,state:'working',name:'Synthetic QA',role:'qa'};
const scope={projectKey:'fixture-project',memberId:m.id,generation:3,conversationId:chat,projectId:p,accountId:'never-output',writerNodeId:'i7',route:'selected'};
const options={projects:[{projectKey:'fixture-project',label:'Synthetic Project'}],members:()=>[m],scope:()=>scope,
 health:{nodes:[{id:'i7',state:'verified',label:'test i7'}]},nodeLabel:()=> 'mac i7',busy:()=>true};

test('exact registry projection identifies employee and renamed selected node, without authority or chat data',()=>{
 const rows=projectBrowserBindingRows(options);
 assert.equal(rows.length,1);assert.deepEqual(rows[0],{projectId:p,conversationId:chat,project:'Synthetic Project',
 employee:'Synthetic QA',role:'qa',generation:3,node:'mac i7',nodeState:'verified',employeeState:'working',communicating:true,route:'selected'});
 assert(!JSON.stringify(rows).includes('never-output'));
 for(const bad of [{generation:2},{memberId:'other'},{projectKey:'other'},{conversationId:'wrong'}])
  assert.deepEqual(projectBrowserBindingRows({...options,scope:()=>({...scope,...bad})}),[]);
 assert.deepEqual(projectBrowserBindingRows({...options,members:()=>[{...m,state:'retired'}]}),[]);
 assert.deepEqual(projectBrowserBindingRows({...options,members:()=>[{...m,state:'replacement_pending'}]}),[]);
 assert.throws(()=>projectBrowserBindingRows({...options,members:()=>[m,m]}),/ambiguous_browser_binding/);
 assert.equal(projectBrowserBindingRows({...options,health:{nodes:[{id:'i7',state:'unreachable'}]}})[0].nodeState,'unreachable');
});

test('owner-local publisher writes restrictive atomic view and removes it on shutdown',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'br-binding-display-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=join(dir,'team-binding-display.json');
 let rows=projectBrowserBindingRows(options),now=1000;
 const publisher=startBrowserBindingPublisher({file,profiles:[profile],readRows:async()=>rows,now:()=>now});
 t.after(()=>publisher.close());
 await publisher.tick();
 const v=JSON.parse(await readFile(file,'utf8'));assert.equal(v.schemaVersion,1);assert.equal(v.observedAt,1000);
 assert.deepEqual(v.allowedBridgeProfiles,[profile]);assert.deepEqual(v.rows,rows);assert.equal((await stat(file)).mode&0o777,0o600);
 rows=[];now=2000;await publisher.tick();
 assert.deepEqual(JSON.parse(await readFile(file,'utf8')).rows,[]);
 await publisher.close();await assert.rejects(readFile(file),{code:'ENOENT'});
 assert.throws(()=>startBrowserBindingPublisher({file,profiles:[],readRows:async()=>[]}),/invalid_browser_binding_configuration/);
});

test('explicit mode-0600 owner configuration survives restart, absent or unsafe is not activated',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'br-binding-config-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const config=join(dir,'browser-binding-display.json'),file=join(dir,'team-binding-display.json');
 assert.equal(readBrowserBindingConfig(dir,{}),null);
 await writeFile(config,JSON.stringify({schemaVersion:1,file,profiles:[profile]}),{mode:0o600});
 assert.deepEqual(readBrowserBindingConfig(dir,{}),{file,profiles:[profile]});
 await chmod(config,0o644);assert.throws(()=>readBrowserBindingConfig(dir,{}),/unsafe_browser_binding_configuration/);
});
