import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import crypto from 'node:crypto';import {createRegistryRouteProofClient,createBridgePreparationClient,createBridgeAccountProofClient,createBridgeMessageJobClient} from '../console/team-registry-route-proof.mjs';import {createProviderRoutePilot} from '../console/team-provider-route-pilot.mjs';
const uuid=()=>crypto.randomUUID();
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'br-registry-proof-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const tokenFile=path.join(dir,'token'),token='a'.repeat(64);fs.writeFileSync(tokenFile,token,{mode:0o600});const profileId=uuid(),registryNodeId=uuid(),pin={nodeId:'i7',projectKey:'qa',memberId:'m',generation:1,profileId,accountId:profileId,providerProjectId:'g-p-'+'a'.repeat(32),conversationId:uuid()};const response={mode:'shadow',verified:true,dispatchAuthorized:false,provider:'session_manager',nodeId:registryNodeId,profileId,projectId:pin.providerProjectId,conversationId:pin.conversationId,verifiedAt:1000,expiresAt:16000};const opts={baseUrl:'http://127.0.0.1:38493/',tokenFile,nodeMap:[{nodeId:'i7',registryNodeId}],now:()=>1000,fetchImpl:async(url,init)=>{assert.equal(url.pathname,'/v1/registry/verify-route');assert.equal(init.redirect,'error');assert.equal(init.method,'POST');assert.equal(init.headers.authorization,'Bearer '+token);assert.deepEqual(JSON.parse(init.body),{profileId:pin.profileId,projectId:pin.providerProjectId,conversationId:pin.conversationId});return Response.json(response);}};return {pin,response,opts,tokenFile};}
test('exact scoped proof rejects mismatched source, stale evidence, unsafe write grant and non-loopback',async t=>{const f=fixture(t),c=createRegistryRouteProofClient(f.opts);assert.equal((await c.verify(f.pin)).registryNodeId,f.response.nodeId);for(const [k,v] of [['nodeId',uuid()],['conversationId',uuid()],['profileId',uuid()],['projectId','g-p-'+'b'.repeat(32)],['expiresAt',1000],['dispatchAuthorized',true]]){const prev=f.response[k];f.response[k]=v;assert.equal(await c.verify(f.pin),null,k);f.response[k]=prev;}assert.throws(()=>createRegistryRouteProofClient({...f.opts,baseUrl:'https://example.com'}),/loopback/);fs.chmodSync(f.tokenFile,0o644);assert.equal(await c.verify(f.pin),null);});
test('isolated pilot compares proof, checks binding again and fails closed while never sending',async t=>{const f=fixture(t);let valid=true,changed=false,calls=0;const directory={async resolveVerifiedBinding(){calls++;return changed&&calls%2===0?{...f.pin,generation:2}:f.pin;}};const c=createRegistryRouteProofClient(f.opts),pilot=createProviderRoutePilot({directory,stores:{},leaseFile:':memory:',now:()=>1000,registryProof:{verify:async pin=>valid?c.verify(pin):null}});try{const args={projectKey:'qa',memberId:'m',expectedGeneration:1,requestId:'one'};valid=false;assert.equal((await pilot.reserve(args)).state,'registry_route_not_verified');assert.equal(pilot.inspect('one'),null);valid=true;changed=true;calls=0;assert.equal((await pilot.reserve({...args,requestId:'two'})).state,'binding_not_verified');assert.equal(pilot.inspect('two'),null);changed=false;const r=await pilot.reserve({...args,requestId:'three'});assert.equal(r.state,'reserved');assert.equal(r.readOnly,true);assert.equal(r.lease.scope.nodeId,'i7');}finally{pilot.close();}});

test('ordinary Chrome observation is exact, read-only and never a dispatch proof',async t=>{
 const f=fixture(t),r={mode:'bridge_observation',provider:'chrome_bridge',nodeId:f.response.nodeId,profileId:f.pin.profileId,projectId:f.pin.providerProjectId,conversationId:f.pin.conversationId,transportConnected:true,ownerBindingRegistered:true,openTabObserved:true,accountVerified:false,dispatchAuthorized:false,observedAt:1000};
 const c=createRegistryRouteProofClient({...f.opts,fetchImpl:async(url,init)=>{assert.equal(url.pathname,'/v1/registry/inspect-bridge-route');assert.equal(init.method,'POST');assert.deepEqual(JSON.parse(init.body),{profileId:f.pin.profileId,projectId:f.pin.providerProjectId,conversationId:f.pin.conversationId});return Response.json(r);}});
 assert.equal((await c.inspectBridge(f.pin)).openTabObserved,true);assert.equal(await c.verify(f.pin),null);
 for(const [k,v] of [['nodeId',uuid()],['profileId',uuid()],['projectId','g-p-'+'b'.repeat(32)],['conversationId',uuid()],['accountVerified',true],['dispatchAuthorized',true],['observedAt',999],['transportConnected',false]]){const prev=r[k];r[k]=v;assert.equal(await c.inspectBridge(f.pin),null,k);r[k]=prev;}
 assert.equal(await c.inspectBridge({...f.pin,accountId:uuid()}),null);
});

test('ordinary preparation requires exact independent credential and fresh Registry scope',async t=>{
 const f=fixture(t),expected={profileId:f.pin.profileId,projectId:f.pin.providerProjectId,conversationId:f.pin.conversationId};const observation={mode:'bridge_observation',...expected,transportConnected:true,accountVerified:false,dispatchAuthorized:false};
 const receipt={...expected,actionId:uuid(),pageReady:true,accountVerified:false,dispatchAuthorized:false,state:'page_ready'};
 let calls=0;const c=createBridgePreparationClient({baseUrl:f.opts.baseUrl,tokenFile:f.tokenFile,nodeId:f.pin.nodeId,profileIds:[f.pin.profileId],registryClient:{inspectBridge:async()=>observation},fetchImpl:async(url,init)=>{calls++;assert.equal(url.pathname,'/v1/provider/activate-chat');assert.equal(init.redirect,'error');assert.deepEqual(JSON.parse(init.body),expected);return Response.json(receipt);}});
 assert.equal(await c.prepare({...f.pin,profileId:uuid()}),null);assert.equal(calls,0);
 observation.transportConnected=false;assert.equal(await c.prepare(f.pin),null);assert.equal(calls,0);observation.transportConnected=true;
 assert.equal((await c.prepare(f.pin)).pageReady,true);receipt.dispatchAuthorized=true;assert.equal(await c.prepare(f.pin),null);receipt.dispatchAuthorized=false;
 receipt.projectId='g-p-'+'b'.repeat(32);assert.equal(await c.prepare(f.pin),null);
});

test('real account proof is separate, precise and expires without dispatch authority',async t=>{
 const f=fixture(t),expected={profileId:f.pin.profileId,projectId:f.pin.providerProjectId,conversationId:f.pin.conversationId};const observation={mode:'bridge_observation',...expected,transportConnected:true,accountVerified:false,dispatchAuthorized:false};
 const receipt={...expected,actionId:uuid(),pageReady:true,accountVerified:true,dispatchAuthorized:false,state:'account_verified',verifiedAt:1000,expiresAt:16000};
 const c=createBridgeAccountProofClient({baseUrl:f.opts.baseUrl,tokenFile:f.tokenFile,nodeId:f.pin.nodeId,profileIds:[f.pin.profileId],registryClient:{inspectBridge:async()=>observation},now:()=>1000,fetchImpl:async(url,init)=>{assert.equal(url.pathname,'/v1/provider/verify-account-route');assert.deepEqual(JSON.parse(init.body),expected);return Response.json(receipt);}});
 assert.equal((await c.verifyAccount(f.pin)).accountVerified,true);
 for(const [key,value] of [['accountVerified',false],['dispatchAuthorized',true],['profileId',uuid()],['expiresAt',1000],['verifiedAt',999],['state','page_ready']]){const previous=receipt[key];receipt[key]=value;assert.equal(await c.verifyAccount(f.pin),null,key);receipt[key]=previous;}
});

test('ordinary job client only submits a new request after exact preparation and proof; duplicate reads receipt',async t=>{
 const f=fixture(t),id=uuid(),scope={profileId:f.pin.profileId,projectId:f.pin.providerProjectId,conversationId:f.pin.conversationId,requestId:id};
 let submitted=0,prepared=0,proofs=0,record=null;
 const c=createBridgeMessageJobClient({baseUrl:f.opts.baseUrl,tokenFile:f.tokenFile,nodeId:f.pin.nodeId,profileIds:[f.pin.profileId],now:()=>1000,
 preparationClient:{prepare:async()=>{prepared++;return {...scope,pageReady:true,dispatchAuthorized:false}}},
 accountProofClient:{verifyAccount:async()=>{proofs++;return {...scope,accountVerified:true,dispatchAuthorized:false,actionId:uuid(),expiresAt:16000}}},
 fetchImpl:async(url,init)=>{const body=JSON.parse(init.body);
  if(url.pathname.endsWith('ordinary-job-state')){assert.deepEqual(body,scope);return record?Response.json(record):Response.json({error:'JOB_NOT_FOUND'},{status:409});}
  assert.equal(url.pathname,'/v1/provider/ordinary-jobs');submitted++;assert.equal(body.text,'fixture');
  record={...scope,state:'dispatching',payloadFingerprint:crypto.createHash('sha256').update(JSON.stringify(['fixture','instant'])).digest('hex'),submitted:null,verifiedCompletion:false,reply:null,modelMode:'instant',modelVerified:false};return Response.json(record,{status:202});
 }});
 assert.equal((await c.submit(f.pin,{requestId:id,text:'fixture'})).state,'dispatching');
 assert.equal((await c.submit(f.pin,{requestId:id,text:'fixture'})).state,'dispatching');
 assert.equal(await c.submit(f.pin,{requestId:id,text:'different'}),null);
 assert.equal(submitted,1);assert.equal(prepared,1);assert.equal(proofs,1);
 record={...record,state:'complete',submitted:true,verifiedCompletion:true,reply:'actual reply',modelVerified:true,userTurnId:'actual-user',replyTurnId:'actual-reply',userTurnSource:'platform_message',replyTurnSource:'platform_message'};assert.equal((await c.inspect(f.pin,id)).reply,'actual reply');
 record.verifiedCompletion=false;assert.equal(await c.inspect(f.pin,id),null);record.verifiedCompletion=true;record.modelVerified=false;record.userTurnSource='observed_ui';record.replyTurnSource='observed_ui';assert.equal((await c.inspect(f.pin,id)).eligibleForAutomation,false);
});
