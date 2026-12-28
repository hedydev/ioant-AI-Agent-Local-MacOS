import assert from 'node:assert/strict';
import {once} from 'node:events';
import {test} from 'node:test';
import {createConsoleServer} from '../console/http-server.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';

test('dashboard exposes only a scoped enrollment count and the board shows the original Lead incident',async t=>{
 const incident={incidentId:'fixture-incident',leadOwnerId:'fixture-lead',status:{state:'waiting_for_chat'},coordination:null};
 const projects=[{projectKey:'lab'},{projectKey:'other'}];
 const service={
  listProjects:()=>projects,
  board:p=>{
   assert.equal(p,'lab');
   return {leaderEnrollmentInbox:[incident],members:[],tasks:[],workspaces:[]};
  }
 };
 const authorize=async(principal,scope)=>principal.kind==='local-console'&&scope.projectKey==='lab'&&scope.action==='board';
 const execute=createTeamOperator({service,authorize});
 const token='enrollment-fixture-token';
 const {server}=createConsoleServer({diagnostics:{record(){}}}, {team:true,token,teamOperator:r=>execute({kind:'local-console'},r)});
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port;
 const post=(body,authenticated=true)=>fetch(origin+'/api/team/operator',{
  method:'POST',headers:{origin,'content-type':'application/json',...(authenticated?{'x-console-token':token}:{})},
  body:JSON.stringify(body),signal:AbortSignal.timeout(3000)
 });
 const unauthorized=await post({action:'dashboard'},false);
 assert.equal(unauthorized.status,403);
 await unauthorized.text();
 const page=await fetch(origin+'/autonomous');
 assert.equal(page.status,200);
 const frameSource=page.headers.get('content-security-policy').split(';').map(x=>x.trim()).find(x=>x.startsWith('frame-src '));
 assert.deepEqual(frameSource?.split(/\s+/).slice(1).sort(),['https://docs.google.com','https://drive.google.com']);
 assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.match(await page.text(),/id="leadEnrollmentInbox"/);
 const legacy=await fetch(origin+'/');
 assert.equal(legacy.status,200);
 assert.doesNotMatch(legacy.headers.get('content-security-policy'),/frame-src/);
 await legacy.text();
 for(const path of ['/team-work-chat-files.js','/team-proposal-envelope.js','/team-drive-references.js','/team-owner-inbox.js','/team-console-density.css']){
  const asset=await fetch(origin+path);
  assert.equal(asset.status,200);
  assert.match(asset.headers.get('content-type'),path.endsWith('.css')?/text\/css/:/javascript/);
  await asset.text();
 }
 const r=await post({action:'dashboard'});
 assert.equal(r.status,200);
 const dashboard=await r.json();
 assert.deepEqual(dashboard.projects.map(p=>p.projectKey),['lab']);
 assert.equal(dashboard.projects[0].attention.enrollment,1);
 assert.ok(!JSON.stringify(dashboard).includes(incident.incidentId));
 const board=await post({action:'board',projectKey:'lab'});
 assert.equal(board.status,200);
 assert.deepEqual((await board.json()).leaderEnrollmentInbox,[incident]);
 const unrelated=await post({action:'board',projectKey:'other'});
 assert.equal(unrelated.status,400);
 assert.equal((await unrelated.json()).reason,'operator_access_denied');
});
