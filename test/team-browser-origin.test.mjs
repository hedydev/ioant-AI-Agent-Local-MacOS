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

test('mobile controls are at least 16px, and the Team viewport does not disable pinch zoom',{skip:!chrome||!existsSync(chrome)},async t=>{
 const {createServer}=await import('node:http');
 const {readFile}=await import('node:fs/promises');
 const profile=mkdtempSync(join(tmpdir(),'team-browser-mobile-'));
 t.after(()=>rmSync(profile,{recursive:true,force:true}));
 const assets=new URL('../console/web/',import.meta.url);
 const page=await readFile(new URL('team-autonomous.html',assets),'utf8');
 assert.match(page,/name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/);
 assert.match(page,/href="\/team-mobile-controls\.css"/);
 assert.doesNotMatch(page,/user-scalable\s*=|maximum-scale\s*=/i);
 const inputs='<main class="workspace"><input type="search"><textarea></textarea><select><option>x</option></select><div contenteditable="true">x</div></main>';
 const probe=`const main=document.querySelector('main');main.dataset.sizes=[...main.children].map(el=>parseFloat(getComputedStyle(el).fontSize)).join(',');`;
 const server=createServer(async(req,res)=>{
  if(req.url==='/'){res.setHeader('content-type','text/html');res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/team.css"><link rel="stylesheet" href="/team-console-density.css"><link rel="stylesheet" href="/team-mobile-controls.css"><script defer src="/probe.js"></script></head><body class="autonomous">'+inputs+'</body></html>');return;}
  if(req.url==='/probe.js'){res.setHeader('content-type','text/javascript');res.end(probe);return;}
  if(!['/team.css','/team-console-density.css','/team-mobile-controls.css'].includes(req.url)){res.writeHead(404);res.end();return;}
  res.setHeader('content-type','text/css');res.end(await readFile(new URL(req.url.slice(1),assets)));
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>server.close());
 const {stdout}=await promisify(execFile)(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--disable-gpu','--no-proxy-server',
  '--disable-background-networking','--disable-component-update','--window-size=390,844',
  ...(process.platform==='linux'&&process.getuid?.()===0?['--no-sandbox']:[]),'--user-data-dir='+profile,
  '--virtual-time-budget=3000','--dump-dom','http://127.0.0.1:'+server.address().port],
  {timeout:24000,maxBuffer:2000000});
 assert.match(stdout,/data-sizes="16,16,16,16"/);
});
