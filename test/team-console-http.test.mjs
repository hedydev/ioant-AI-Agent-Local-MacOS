import test from 'node:test';
import assert from 'node:assert/strict';
import {createConsoleServer} from '../console/http-server.mjs';
import {createServer} from 'node:net';
test('team Console serves assets and protects operator endpoint',async()=>{
 const probe=createServer();
 await new Promise((resolve,reject)=>{probe.once('error',reject);probe.listen(0,'127.0.0.1',resolve);});
 const port=probe.address().port;
 await new Promise(resolve=>probe.close(resolve));
 const token='test-token',origin='http://127.0.0.1:'+port;
 let calls=0;
 const {server}=createConsoleServer({diagnostics:{record(){}}},{port,token,team:true,teamOperator:async request=>{calls++;return {state:'ok',request};}});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 try{
 const page=await fetch(origin+'/autonomous');assert.equal(page.status,200);const html=await page.text();
 assert.match(html,/schedulerState/);
 assert.match(html,/<select id="project"/);
 assert.match(html,/id="viewTitle"/);
 const views=[...html.matchAll(/data-view="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(views,['dashboard','projects','talent','secretary','providers','runtime','overview','office','approvals','work-chat','tasks','people','knowledge','behavior','leader','skills','execution','permissions','settings']);
 assert.doesNotMatch(html,/<section(?![^>]*hidden)[^>]*data-panel="(?!dashboard)/);
 const js=await fetch(origin+'/team-autonomous.js');assert.equal(js.status,200);
 const secretary=await fetch(origin+'/team-secretary-ui.js');assert.equal(secretary.status,200);assert.match(await secretary.text(),/bindSecretaryInbox/);
 assert.match(html,/id="officeAssistantDialog"/);
 for(const [path,marker] of [['/team-office-assistant.js',/officeAssistantStatus/],['/team-office-assistant-avatar.js',/buildOfficeAssistant/]]){const asset=await fetch(origin+path);assert.equal(asset.status,200);assert.match(await asset.text(),marker);}
 const post=headers=>fetch(origin+'/api/team/operator',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify({action:'board',projectKey:'fixture'})});
 assert.equal((await post({})).status,403);
 assert.equal((await post({'x-console-token':token,origin:'https://example.invalid'})).status,403);
 assert.equal(calls,0);
 const ok=await post({'x-console-token':token,origin});assert.equal(ok.status,200);assert.equal((await ok.json()).state,'ok');assert.equal(calls,1);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
