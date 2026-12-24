import {constants,closeSync,fstatSync,openSync,readFileSync} from 'node:fs';
import {createRegistryRouteProofClient,createBridgePreparationClient,createBridgeAccountProofClient,createBridgeMessageJobClient} from './team-registry-route-proof.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const key=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const project=v=>typeof v==='string'&&/^g-p-[a-f0-9]{32}$/.test(v);
const path=v=>typeof v==='string'&&v.startsWith('/')&&v.length<1024;
const exact=(v,fields)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k));
const loopback=v=>{try{const u=new URL(v);return u.protocol==='http:'&&['127.0.0.1','[::1]','localhost'].includes(u.hostname)&&u.pathname==='/'&&!u.username&&!u.password&&!u.search&&!u.hash;}catch{return false;}};
// Profiles can share one physical computer/port but never share implicit
// dispatch identity. Credentials remain separate from the registry catalog.
export function createOrdinaryChromeConfig(raw,{fetchImpl=fetch,now=Date.now}={}){
 if(!exact(raw,['version','registry','nodes','bindings'])||![1,2].includes(raw.version)||!exact(raw.registry,['baseUrl','tokenFile'])||!loopback(raw.registry.baseUrl)||!path(raw.registry.tokenFile)||!Array.isArray(raw.nodes)||!raw.nodes.length||raw.nodes.length>8||!Array.isArray(raw.bindings)||!raw.bindings.length||raw.bindings.length>320)throw Error('ordinary_config_invalid');
 const nodes=new Map(),profiles=new Set(),registryIds=new Set(),labels=new Map();
 const label=v=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=80&&!/[\p{Cc}\p{Cf}]/u.test(v);
 const v2=raw.version===2;
 for(const n of raw.nodes){
  if(!exact(n,['nodeId','registryNodeId','baseUrl','profileIds','preparationTokenFile','accountTokenFile','messageTokenFile',...(v2?['label','profileLabels']:[])])||!key(n.nodeId)||nodes.has(n.nodeId)||!uuid(n.registryNodeId)||registryIds.has(n.registryNodeId)||!loopback(n.baseUrl)||!Array.isArray(n.profileIds)||!n.profileIds.length||n.profileIds.length>100||n.profileIds.some(p=>!uuid(p)||profiles.has(p))||new Set(n.profileIds).size!==n.profileIds.length||![n.preparationTokenFile,n.accountTokenFile,n.messageTokenFile].every(path)||new Set([raw.registry.tokenFile,n.preparationTokenFile,n.accountTokenFile,n.messageTokenFile]).size!==4)throw Error('ordinary_config_node_invalid');
  if(v2&&(!label(n.label)||!exact(n.profileLabels,n.profileIds)||!n.profileIds.every(p=>label(n.profileLabels[p]))))throw Error('ordinary_config_profile_labels_invalid');
  n.profileIds.forEach(p=>{profiles.add(p);labels.set(p,{nodeId:n.nodeId,nodeLabel:v2?n.label.trim():n.nodeId,profileId:p,profileLabel:v2?n.profileLabels[p].trim():'Profile · '+p.slice(-8)});});registryIds.add(n.registryNodeId);nodes.set(n.nodeId,Object.freeze({...n,profileIds:Object.freeze([...n.profileIds])}));
 }
 const bindings=new Map(),chats=new Set();
 for(const b of raw.bindings){const n=nodes.get(b?.nodeId),member=b?.projectKey+'|'+b?.memberId;
  if(!exact(b,['nodeId','projectKey','memberId','generation','accountId','profileId','providerProjectId','conversationId'])||!n||!key(b.projectKey)||!key(b.memberId)||!Number.isSafeInteger(b.generation)||b.generation<1||!n.profileIds.includes(b.profileId)||b.accountId!==b.profileId||!project(b.providerProjectId)||!uuid(b.conversationId)||bindings.has(member)||chats.has(b.conversationId))throw Error('ordinary_config_binding_invalid');
  bindings.set(member,Object.freeze({...b}));chats.add(b.conversationId);
 }
 const registryProof=createRegistryRouteProofClient({...raw.registry,nodeMap:[...nodes.values()].map(n=>({nodeId:n.nodeId,registryNodeId:n.registryNodeId})),fetchImpl,now});
 const clients=new Map(),proofClients=new Map();for(const n of nodes.values()){const opts={baseUrl:n.baseUrl,nodeId:n.nodeId,profileIds:n.profileIds,registryClient:registryProof,fetchImpl,now};const preparationClient=createBridgePreparationClient({...opts,tokenFile:n.preparationTokenFile}),accountProofClient=createBridgeAccountProofClient({...opts,tokenFile:n.accountTokenFile});proofClients.set(n.nodeId,{preparationClient,accountProofClient});clients.set(n.nodeId,createBridgeMessageJobClient({...opts,tokenFile:n.messageTokenFile,preparationClient,accountProofClient}));}
 const assignment=s=>bindings.get(s.projectKey+'|'+s.memberId);
 const exactPin=(s,b)=>b?.generation===s.generation&&b.providerProjectId===s.projectId&&b.conversationId===s.conversationId&&b.accountId===s.accountId;
 const view=s=>{const b=assignment(s);return {required:v2,assigned:!!b,exact:exactPin(s,b),profiles:[...labels.values()].map(x=>({...x,eligible:exactPin(s,b)&&b.profileId===x.profileId&&b.nodeId===x.nodeId}))};};
 async function observe(s){const b=assignment(s);if(!exactPin(s,b))return null;return registryProof.inspectBridge(b);}
 async function verify(s,profileId){const b=assignment(s);if(!exactPin(s,b)||b.profileId!==profileId)return false;const c=proofClients.get(b.nodeId);const prepared=await c.preparationClient.prepare(b);if(!prepared?.pageReady||prepared.dispatchAuthorized!==false)return false;const proof=await c.accountProofClient.verifyAccount(b);return proof?.accountVerified===true&&proof.dispatchAuthorized===false&&proof.profileId===b.profileId&&proof.projectId===b.providerProjectId&&proof.conversationId===b.conversationId&&proof.expiresAt>now();}
 return Object.freeze({registryProof,requireOperatorSelection:v2,coveredProject:p=>[...bindings.values()].some(b=>b.projectKey===p),view,observe,verify,select:s=>!!assignment(s),resolvePin:s=>assignment(s)??null,clientFor:pin=>nodes.get(pin.nodeId)?.profileIds.includes(pin.profileId)?clients.get(pin.nodeId):null});
}
export function loadOrdinaryChromeConfig(file){
 if(!file)return null;if(!path(file))throw Error('ordinary_config_private_path_required');
 const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);try{const stat=fstatSync(fd);if(!stat.isFile()||stat.uid!==process.getuid()||stat.mode&0o077||stat.size<1||stat.size>180000)throw Error('ordinary_config_private_file_required');return createOrdinaryChromeConfig(JSON.parse(readFileSync(fd,'utf8')));}finally{closeSync(fd);}
}
