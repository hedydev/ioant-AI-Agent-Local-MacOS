import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createConsoleServer} from '../console/http-server.mjs';

test('attachment intake requires the dedicated enabled same-origin owner route',async t=>{
 const received=[],ordinary=[];
 async function start(enabled){
  const host=createConsoleServer({diagnostics:{record(){}}},{team:true,port:0,
   teamOperator:async input=>{ordinary.push(input);return {ok:true};},
   teamOwnerAttachmentOperator:enabled?async input=>{received.push(input);return {ok:true};}:undefined});
  host.server.listen(0,'127.0.0.1');
  await once(host.server,'listening');
  t.after(()=>new Promise(resolve=>host.server.close(resolve)));
  return host;
 }
 const disabled=await start(false),enabled=await start(true);
 const file=Buffer.alloc(70000,0x78);
 const payload={projectKey:'qa',memberId:'dev',expectedGeneration:1,messageId:'test',body:'QA',
  attachments:[{name:'验收.txt',mime:'text/plain',size:file.length,dataBase64:file.toString('base64')}]};
 const post=(host,path,body,override={})=>fetch(host.origin+path,{method:'POST',
  headers:{origin:host.origin,'x-console-token':host.token,'content-type':'application/json',...override},
  body:JSON.stringify(body)});
 const attachment='/api/team/owner-dm-attachments';
 assert.equal((await post(disabled,attachment,payload)).status,404);
 assert.equal((await post(enabled,attachment,payload,{origin:'http://127.0.0.1:56789'})).status,403);
 assert.equal((await post(enabled,attachment,payload,{'x-console-token':'invalid'})).status,403);
 assert.equal((await post(enabled,attachment,{...payload,action:'sendOwnerWorkChatAttachments'})).status,400);
 assert.equal((await post(enabled,'/api/team/operator',{action:'sendOwnerWorkChatAttachments'})).status,404);
 assert.equal((await post(enabled,'/api/team/operator',payload)).status,413);
 assert.deepEqual([received.length,ordinary.length],[0,0]);
 assert.equal((await post(enabled,attachment,payload)).status,200);
 assert.equal(received.length,1);
 assert.equal(received[0].attachments[0].name,payload.attachments[0].name);
 assert.equal(received[0].action,'sendOwnerWorkChatAttachments');
});
