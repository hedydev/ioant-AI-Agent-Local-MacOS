import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatDockClient} from '../console/team-chatdock-client.mjs';
test('discovery uses authenticated read-only provider routes',async()=>{
 const calls=[];
 const client=createChatDockClient({token:'test-token',fetchImpl:async(url,options)=>{calls.push([url,options]);return Response.json({items:[]});}});
 await client.runtime();await client.accounts();await client.projects('account');await client.projectConversations('account','project','next&cursor');
 assert.deepEqual(calls.map(([u])=>u.pathname),['/v1/provider/runtime','/v1/provider/accounts','/v1/provider/projects','/v1/provider/project-conversations']);
 assert.equal(calls[3][0].searchParams.get('cursor'),'next&cursor');
 for(const [,o] of calls){assert.equal(o.method,'GET');assert.equal(o.headers.authorization,'Bearer test-token');assert.equal(o.redirect,'error');}
});
test('reject remote endpoints, missing credentials and invalid query',async()=>{
 assert.throws(()=>createChatDockClient({baseUrl:'http://example.com',token:'test'}),/loopback/);
 assert.throws(()=>createChatDockClient({token:''}),/token/);
 const client=createChatDockClient({token:'test',fetchImpl:async()=>{throw Error('unexpected_fetch');}});
 await assert.rejects(client.projects(''),/invalid_query/);
});
test('provider errors do not expose response body',async()=>{
 const client=createChatDockClient({token:'test',fetchImpl:async()=>new Response('private body',{status:401})});
 await assert.rejects(client.accounts(),{message:'chatdock_http_401'});
});
test('bounded provider response',async()=>{
 const client=createChatDockClient({token:'test',fetchImpl:async()=>new Response('x'.repeat(4*1024*1024+1))});
 await assert.rejects(client.accounts(),/response_too_large/);
});
