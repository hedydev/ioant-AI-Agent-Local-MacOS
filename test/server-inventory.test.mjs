import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inventoryTool,serverTools} from '../integrations/chatgpt-openclaw/server-inventory.mjs';
import {awsInventory,saveAwsSchedule,awsSettings} from '../integrations/chatgpt-openclaw/aws-inventory.mjs';
import {routedCatalog,routeCall} from '../integrations/chatgpt-openclaw/project-router.mjs';
test('persistent catalog survives calls and refuses target replacement and injection',async()=>{
 const dir=await realpath(await mkdtemp(join(tmpdir(),'servers-')));
 try{
 assert.equal((await inventoryTool('openclaw_server_register',{server_id:'dev',name:'Dev',ssh_target:'aws-dev'},{dir})).state,'registered');
 const d=await inventoryTool('openclaw_servers',{},{dir});assert.equal(d.servers[0].ssh_target,'aws-dev');assert.equal(d.servers[0].stale,true);
 assert.equal((await inventoryTool('openclaw_server_register',{server_id:'dev',name:'Dev',ssh_target:'other'},{dir})).state,'blocked');
 assert.equal((await inventoryTool('openclaw_server_register',{server_id:'evil',name:'Dev',ssh_target:'-oProxyCommand=evil'},{dir})).state,'blocked');
 assert.equal((await inventoryTool('openclaw_server_inspect',{server_id:'../x'},{dir})).state,'blocked');
 }finally{await rm(dir,{recursive:true});}
});
test('expired AWS login prevents all cloud discovery calls',async()=>{
 const calls=[];const r=await awsInventory({refresh:true},{command:async(f,args)=>{calls.push(args);return {ok:false};}});
 assert.equal(r.state,'login_required');assert.equal(calls.length,1);assert.deepEqual(calls[0].slice(0,2),['sts','get-caller-identity']);
});
test('catalog and dispatch expose global servers without project key',async()=>{
 const route={shared:true,dynamic:true,bindings:[],getBindings:()=>[]};
 const catalog=routedCatalog([],route);for(const t of serverTools)assert.ok(catalog.some(c=>c.name===t.name));
 assert.ok(catalog.some(c=>c.name==='openclaw_aws_inventory'));
 const r=await routeCall('openclaw_servers',{},{route,globalInvoke:async()=>({state:'ok'})});assert.equal(r.state,'ok');
});
test('AWS success persists snapshots, distinguishes missing metrics/billing, cache read has no network',async()=>{
 const dir=await realpath(await mkdtemp(join(tmpdir(),'aws-inventory-'))),calls=[];
 const command=async(f,args)=>{calls.push(args);let d={};
 if(args[1]==='get-instances')d={instances:[{name:'new-server',bundleId:'small',state:{name:'running'},hardware:{cpuCount:2,ramSizeInGb:2},location:{regionName:'ap-southeast-1'}}]};
 if(args[1]==='get-bundles')d={bundles:[{bundleId:'small',price:12,transferPerMonthInGb:3072}]};
 if(['get-instance-metric-data','get-cost-and-usage','describe-instances'].includes(args[1]))return {ok:false};
 return {ok:true,stdout:JSON.stringify(d)};
 };
 try{
 const r=await awsInventory({refresh:true},{dir,command});assert.equal(r.state,'aws_inventory');assert.equal(r.snapshot.servers[0].name,'new-server');assert.equal(r.snapshot.servers[0].trafficBytes.NetworkOut,null);assert.equal(r.snapshot.currentMonthBill,null);assert.equal(r.snapshot.monthlyBundleEstimateUSD,12);
 const before=calls.length,cached=await awsInventory({},{dir,command});assert.equal(calls.length,before);assert.equal(cached.snapshot.servers.length,1);
 const expired=await awsInventory({refresh:true},{dir,command:async()=>({ok:false})});assert.equal(expired.state,'login_required');assert.deepEqual(expired.snapshot,cached.snapshot);
 assert.ok(calls.every(a=>['get-caller-identity','get-instances','get-bundles','get-instance-metric-data','describe-instances','get-cost-and-usage'].includes(a[1])));
 }finally{await rm(dir,{recursive:true});}
});

test('schedule is persisted, defaults off and rejects unsupported intervals',async()=>{
 const dir=await realpath(await mkdtemp(join(tmpdir(),'aws-schedule-')));try{
 assert.equal((await awsSettings(dir)).refreshHours,0);
 await saveAwsSchedule({refreshHours:24},{dir});assert.equal((await awsSettings(dir)).refreshHours,24);
 await assert.rejects(saveAwsSchedule({refreshHours:1},{dir}),/invalid_aws_schedule/);
 }finally{await rm(dir,{recursive:true});}
});
