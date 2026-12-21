import test from 'node:test';
import assert from 'node:assert/strict';
import {lstatSync,mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {request} from 'node:http';
import {pathToFileURL} from 'node:url';
import {createTeamLocalScreenshotPoster,createTeamLocalOwnerFilePoster} from '../console/team-screenshot-local-bridge.mjs';
const {createEmployeeScreenshotLocalBridge}=await import(pathToFileURL(process.env.TEAM_SCREENSHOT_PROVIDER_BRIDGE).href);
async function fixture(t,{allowed=true,ownerFiles=false}={}){
 const root=mkdtempSync(join(realpathSync('/tmp'),'shot-bridge-')),configPath=join(root,'bridge.json');
 const config={socketPath:join(root,'shot-test.sock'),secret:'a'.repeat(64),accountId:randomUUID(),projectId:'g-p-'+'b'.repeat(32)};
 writeFileSync(configPath,JSON.stringify(config),{mode:0o600});
 const bridge=createEmployeeScreenshotLocalBridge({configPath,allowOwnerFiles:ownerFiles,verifyMembership:async()=>allowed,verifyRuntimeTarget:async()=>true,
  readConversation:async()=>({})});
 t.after(async()=>{await bridge.close();rmSync(root,{recursive:true,force:true});});await bridge.listen();
 const q={accountId:config.accountId,projectId:config.projectId,conversationId:randomUUID(),requestId:randomUUID(),
  modelMode:'instant',text:'Synthetic test',attachments:[{name:'proof.png',mime:'image/png',sha256:'d'.repeat(64),size:4,dataBase64:'MTIzNA=='}]};
 const posts=[];
 const poster=(ownerFiles?createTeamLocalOwnerFilePoster:createTeamLocalScreenshotPoster)({configPath,baseUrl:'http://127.0.0.1:38479',token:'separate-provider-token',
  async fetchImpl(url,options){posts.push({url:url.href,options});return {ok:true,json:async()=>({job:{id:randomUUID(),requestId:q.requestId,
    accountId:q.accountId,projectId:q.projectId,conversationId:q.conversationId}})};}});
 const direct=(auth,packet)=>new Promise((resolve,reject)=>{
  const r=request({socketPath:config.socketPath,path:'/permit',method:'POST',headers:{authorization:'Bearer '+auth,'content-type':'application/json'}},
    s=>{s.resume();s.on('end',()=>resolve(s.statusCode));});
  r.on('error',reject);r.end(JSON.stringify(packet));});
 const packet={scope:Object.fromEntries(['accountId','projectId','conversationId','requestId'].map(k=>[k,q[k]])),
  file:Object.fromEntries(['name','mime','size','sha256'].map(k=>[k,q.attachments[0][k]])),expiresAt:Date.now()+1000};
 return {config,q,poster,posts,bridge,direct,packet};
}
test('private socket rejects the regular provider token and wrong project before a provider POST',async t=>{
 const f=await fixture(t);
 assert.equal(lstatSync(f.config.socketPath).mode&0o777,0o600);
 assert.equal(await f.direct('separate-provider-token',f.packet),403);
 assert.equal(await f.direct(f.config.secret,{...f.packet,scope:{...f.packet.scope,projectId:'g-p-'+'f'.repeat(32)}}),409);
 assert.equal(f.posts.length,0);assert.equal(f.bridge.pilot.scope,undefined);
});
test('one approved manifest gets one normal provider POST, and the same request cannot reissue',async t=>{
 const f=await fixture(t),revalidate=async()=>true;
 await f.poster(f.q,{revalidate});
 await assert.rejects(f.poster(f.q,{revalidate}),/unverified/);
 assert.equal(f.posts.length,1);
 assert.equal(f.posts[0].options.headers.authorization,'Bearer separate-provider-token');
 assert.equal(f.bridge.pilot.matchesManifest(f.packet.scope,[f.packet.file]),true);
 assert.equal(f.bridge.pilot.matchesManifest(f.packet.scope,[{...f.packet.file,sha256:'f'.repeat(64)}]),false);
});
test('rechecking an approval revoked while issuing the permit prevents any provider POST',async t=>{
 const f=await fixture(t);let n=0;
 await assert.rejects(f.poster(f.q,{revalidate:async()=>++n===1}),/unverified/);
 assert.equal(n,2);assert.equal(f.posts.length,0);
});
test('membership failure aborts before any provider POST',async t=>{
 const f=await fixture(t,{allowed:false});
 await assert.rejects(f.poster(f.q,{revalidate:async()=>true}),/unverified/);
 assert.equal(f.posts.length,0);
});
test('owner-selected image and ordinary file use one exact native permit; video is rejected',async t=>{
 const f=await fixture(t,{ownerFiles:true});
 const bytes=Buffer.from('synthetic file only'),image=Buffer.from('89504e470d0a1a0a','hex');
 const make=(name,mime,b)=>({name,mime,size:b.length,dataBase64:b.toString('base64')});
 const png=make('proof.png','image/png',image),txt=make('details.txt','text/plain',bytes);
 const video=make('sample.mp4','video/mp4',bytes);
 await assert.rejects(f.poster({...f.q,attachments:[video]},{revalidate:async()=>true}),/invalid_attachments/);
 assert.equal(f.posts.length,0);
 await f.poster({...f.q,attachments:[png,txt]},{revalidate:async()=>true});
 const manifest=[png,txt].map(({dataBase64,...v})=>({...v,sha256:createHash('sha256').update(Buffer.from(dataBase64,'base64')).digest('hex')}));
 assert.equal(f.bridge.pilot.matchesManifest(f.packet.scope,manifest),true);
 assert.equal(f.bridge.pilot.matchesManifest(f.packet.scope,[...manifest].reverse()),false);
 assert.equal(f.posts.length,1);
 const payload=JSON.parse(f.posts[0].options.body);
 assert.deepEqual(payload.attachments.map(v=>v.mime),['image/png','text/plain']);
});
