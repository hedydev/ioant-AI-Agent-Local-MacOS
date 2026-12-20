import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamStaticPreview,withTeamStaticPreview} from '../console/team-delivery-static-preview.mjs';
const candidate='a'.repeat(40);
const scope={projectKey:'lab',targetId:'snake',id:'job',requestRevision:3,version:2,phaseId:'classic',operationId:'operation',candidate,step:'preview'};
const record={verified:true,projectKey:'lab',targetId:'snake',commit:candidate,path:'/approved/repo',files:['index.html','src/main.js'],ttlMs:2000};
const content={'index.html':'<!doctype html><title>Example</title><script src="/src/main.js"></script>','src/main.js':'document.title="Playable";'};
test('preview uses fixed assets and loopback; same operation reuses the same server',async t=>{
 const argv=[];let allowed=true;
 const p=createTeamStaticPreview({resolveTarget:()=>allowed?record:null,run:async(_exe,args)=>{const file=args.at(-1).split(':')[1];argv.push(file);return {ok:true,processGroupAbsent:true,stdout:content[file]};}});
 t.after(()=>p.close());
 const core={start:async()=>3,inspect:async()=>4};
 const adapter=withTeamStaticPreview(core,p);
 assert.equal(await adapter.start({...scope,step:'verify'}),3);
 await Promise.all([adapter.start(scope),adapter.start(scope)]);
 const proof=await adapter.inspect(scope);
 assert.match(proof.url,/^http:\/\/127\.0\.0\.1:\d+\/$/);
 assert.equal(proof.commit,candidate);
 assert.deepEqual(argv,record.files);
 assert.equal((await fetch(proof.url+'src/main.js')).status,200);
 assert.equal((await fetch(proof.url+'.git/config')).status,404);
 assert.equal((await fetch(proof.url,{method:'POST'})).status,405);
 assert.equal((await adapter.inspect({...scope,operationId:'other'})),null);
 allowed=false;assert.equal(await adapter.inspect(scope),null);
});

test('approval must pin the exact candidate and cannot include hidden or traversal assets',async()=>{
 const p=createTeamStaticPreview({resolveTarget:()=>({...record,files:['index.html','.git/config']}),run:async()=>{throw Error('not called');}});
 try{await assert.rejects(p.start(scope),/target_unverified/);}finally{await p.close();}
});
