import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {createConsoleServer} from '../console/http-server.mjs';

const host='owner.demo.ts.net',origin='https://'+host,login='owner@example.org';
function get(port,opts={}){
 return new Promise((ok,bad)=>{
  const r=request({host:'127.0.0.1',port,path:opts.path??'/autonomous',method:opts.method??'GET',headers:opts.headers??{}},res=>{
   let body='';res.setEncoding('utf8');res.on('data',v=>body+=v);res.on('end',()=>ok({status:res.statusCode,headers:res.headers,body}));
  });
  r.on('error',bad);r.end(opts.body);
 });
}
test('tailnet Team listener requires the owner for page, assets and operations, and never serves the legacy pilot API',async t=>{
 const hits=[];
 const {server,token}=createConsoleServer({diagnostics:{record(){}}},{team:true,tailnetAccess:{hostname:host,ownerLogin:login},teamOperator:x=>{hits.push(x);return {scope:'team'};}});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>server.close());
 const port=server.address().port;
 for(const headers of [{host},{host,'tailscale-user-login':'other@example.org'},{host:'127.0.0.1:'+port,'tailscale-user-login':login},
  {host,'tailscale-user-login':login+', other@example.org'}]){
  const r=await get(port,{headers});assert.equal(r.status,403);assert.ok(!r.body.includes(token));
 }
 const owner={host,'tailscale-user-login':login};
 assert.equal((await get(port,{headers:owner})).status,200);
 assert.equal((await get(port,{path:'/team-autonomous.js',headers:{host}})).status,403);
 const options={path:'/api/team/operator',method:'POST',body:'{"action":"dashboard"}',
  headers:{...owner,'content-type':'application/json','x-console-token':token,origin}};
 assert.equal((await get(port,options)).status,200);
 assert.equal((await get(port,{...options,headers:{...options.headers,origin:'https://elsewhere.example'}})).status,403);
 assert.equal((await get(port,{...options,headers:{...options.headers,'x-console-token':'wrong'}})).status,403);
 assert.equal((await get(port,{...options,path:'/api/team'})).status,404);
 assert.equal(hits.length,1);
});

test('separate HTTPS port accepts only its exact host and same origin',async t=>{
 const route=host+':8443';
 const {server,token}=createConsoleServer({diagnostics:{record(){}}},{team:true,tailnetAccess:{hostname:host,ownerLogin:login,httpsPort:8443},teamOperator:()=>({scope:'team'})});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>server.close());
 const port=server.address().port;
 const headers={host:route,'tailscale-user-login':login,'content-type':'application/json','x-console-token':token,origin:'https://'+route};
 const post={path:'/api/team/operator',method:'POST',body:'{"action":"dashboard"}',headers};
 assert.equal((await get(port,post)).status,200);
 assert.equal((await get(port,{...post,headers:{...headers,origin}})).status,403);
 assert.equal((await get(port,{...post,headers:{...headers,host}})).status,403);
});

test('owner console roots redirect to the actual Team UI instead of invoking the retired pilot',async t=>{
 const {server}=createConsoleServer({diagnostics:{record(){}}},{
  team:true,teamOperatorOnly:true,tailnetAccess:{hostname:host,ownerLogin:login,httpsPort:8443},
  teamOperator:()=>{throw Error('no_team_mutation_expected');},
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>server.close());
 const port=server.address().port,headers={host:host+':8443','tailscale-user-login':login};
 assert.equal((await get(port,{path:'/',headers:{host:host+':8443'}})).status,403);
 const result=await get(port,{path:'/',headers});
 assert.equal(result.status,302);assert.equal(result.headers.location,'/autonomous');
 assert.equal((await get(port,{path:'/team-session.js',headers})).status,200);
 assert.equal((await get(port,{path:'/team-mobile-controls.css',headers})).status,200);
});
