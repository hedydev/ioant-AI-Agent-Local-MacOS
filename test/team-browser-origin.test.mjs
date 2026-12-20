import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createConsoleServer} from '../console/http-server.mjs';

const chrome=process.env.TEAM_TEST_CHROME;
test('actual Chromium dashboard POST uses the console origin, not a null origin',{skip:!chrome||!existsSync(chrome)},async t=>{
 const profile=mkdtempSync(join(tmpdir(),'team-browser-origin-'));
 t.after(()=>rmSync(profile,{recursive:true,force:true}));
 const origins=[],actions=[];
 const {server}=createConsoleServer({diagnostics:{record(){}}},{
  team:true,teamOperatorOnly:true,teamOperator:payload=>{actions.push(payload.action);return {projects:[]};}
 });
 server.prependListener('request',req=>{
  if(req.url==='/api/team/operator')origins.push(req.headers.origin);
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>server.close());
 const origin='http://127.0.0.1:'+server.address().port;
 await promisify(execFile)(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--disable-gpu','--no-proxy-server',
  '--disable-background-networking','--disable-component-update',...(process.platform==='linux'&&process.getuid?.()===0?['--no-sandbox']:[]),
  '--user-data-dir='+profile,'--virtual-time-budget=4000','--dump-dom',origin+'/autonomous'],
  {timeout:24000,maxBuffer:2000000});
 assert.ok(origins.length,'browser did not POST');
 assert.deepEqual(new Set(origins),new Set([origin]));
 assert.ok(actions.includes('dashboard'),'dashboard did not reach the authenticated operator');
});
