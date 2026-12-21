import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeNativeAttachments,nativeAttachmentEligible,nativeAttachmentReady,sameDraftFiles} from '../console/web/team-native-attachment-send.js';
import {createTeamSession} from '../console/web/team-session.js';

const row={id:1,file:new File(['测试附件'],'例.txt',{type:'text/plain'})};
test('only native-ready matching member generation sees file delivery capability',()=>{
 const board={ownerDmAttachmentReady:{dev:{enabled:true,generation:2}}};
 assert.equal(nativeAttachmentReady(board,{id:'dev',generation:2}),true);
 assert.equal(nativeAttachmentReady(board,{id:'dev',generation:1}),false);
 assert.equal(nativeAttachmentReady(board,{id:'other',generation:2}),false);
});
test('attachments encode as exact bytes and immutable draft selection',async()=>{
 const [wire]=await encodeNativeAttachments([row]);
 assert.equal(wire.name,'例.txt');
 assert.equal(Buffer.from(wire.dataBase64,'base64').toString('utf8'),'测试附件');
 assert.equal(nativeAttachmentEligible([{id:2,file:new File(['x'],'sample.mp4',{type:'video/mp4'})}]),false);
 assert.equal(sameDraftFiles([row],[{...row}]),true);
 assert.equal(sameDraftFiles([row],[{...row,file:new File(['x'],'例.txt',{type:'text/plain'})}]),false);
});
test('native file writes go to separate route and are never replayed after auth recovery',async()=>{
 const called=[];
 const session=createTeamSession({token:'a'.repeat(64),refreshToken:async()=> 'b'.repeat(64),
  fetchImpl:async(route,opts)=>{called.push({route,body:JSON.parse(opts.body)});return Response.json({reason:'local_session_required'},{status:403});}});
 await assert.rejects(session({action:'sendOwnerWorkChatAttachments',projectKey:'demo',attachments:[]}),/retry_manually/);
 assert.deepEqual(called,[{route:'/api/team/owner-dm-attachments',body:{projectKey:'demo',attachments:[]}}]);
});
