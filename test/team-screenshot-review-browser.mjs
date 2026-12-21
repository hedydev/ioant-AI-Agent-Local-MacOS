import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {access,mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const members=[{id:'qa',role:'qa',state:'idle',name:'QA 截图',generation:1},{id:'dev',role:'developer',state:'idle',name:'接收开发',generation:2}];
const project={projectKey:'fixture',label:'Screenshot QA',members};
const r={projectKey:'fixture',state:'pending',artifactId:'artifact',reviewId:'review',digest:'b'.repeat(64),
 memberId:'qa',recipientId:'dev',generation:1,recipientGeneration:2,name:'proof.png',size:124,taskId:'task-a',
 taskRevision:6,branch:'qa/ui',commit:'a'.repeat(40),sha256:'c'.repeat(64)};
const decisions=[],seen=[],misses=[],bugs=[];
const base=new URL('../console/web/',import.meta.url);
const endpoint=createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://local-fixture');
  if(u.pathname==='/api/team/operator'){
   let raw='';for await(const c of req)raw+=c;
   const q=JSON.parse(raw);seen.push(q.action);
   let out={};
   if(q.action==='dashboard')out={projects:[project]};
   if(q.action==='teamTemplates'||q.action==='talentCatalog')out={templates:[]};
   if(q.action==='board')out={members,tasks:[],scheduler:{automatic:false},operatorControls:{},productRequests:[],
    ownerWorkChatReady:{dev:true,qa:true},employeeScreenshotReviews:[{...r},{...r,projectKey:'different',name:'wrong.png'}]};
   if(q.action==='listOwnerWorkChat')out={memberId:q.memberId,generation:q.expectedGeneration,messages:[]};
   if(q.action==='decideScreenshotReview'){
    decisions.push(q);
    if(q.reviewId!==r.reviewId||q.artifactId!==r.artifactId||q.expectedDigest!==r.digest||q.projectKey!==r.projectKey||q.decision!=='approve')
     return res.writeHead(400).end();
    r.state='approved';out=r;
   }
   res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify(out));
  }
  if(u.pathname.startsWith('/api/'))return res.writeHead(404).end();
  const name=u.pathname==='/autonomous'?'team-autonomous.html':basename(u.pathname);
  if(!/^team(?:-[a-zA-Z0-9_.-]+)?\.(html|js|css)$/.test(name)){misses.push(name);return res.writeHead(404).end();}
  const file=(await readFile(new URL(name,base),'utf8')).replace('{{CONSOLE_TOKEN}}','a'.repeat(64));
  res.writeHead(200,{'content-type':name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html; charset=utf-8'});res.end(file);
 }catch{res.writeHead(404).end();}
});
const chrome=process.env.TEAM_QA_CHROME??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
await access(chrome);
const root=await mkdtemp(join(tmpdir(),'team-screenshot-card-browser-'));
let child,ws;
async function waitFor(fn){
 for(let i=0;i<100;i++){try{const out=await fn();if(out)return out;}catch{}await sleep(100);}
 throw Error('browser_assertion_timeout');
}
try{
 await new Promise(resolve=>endpoint.listen(0,'127.0.0.1',resolve));
 child=spawn(chrome,['--headless=new','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',
  '--no-first-run','--disable-background-networking','--disable-sync','--disable-component-update','--no-default-browser-check',
  '--window-size=400,840','--user-data-dir='+root,'about:blank'],{stdio:'ignore'});
 const port=await waitFor(async()=>Number((await readFile(join(root,'DevToolsActivePort'),'utf8')).split('\n')[0]));
 const targets=await waitFor(async()=>{const rows=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();return rows.find(x=>x.type==='page');});
 ws=new WebSocket(targets.webSocketDebuggerUrl);await once(ws,'open');
 let seq=0;const pending=new Map();
 ws.addEventListener('message',event=>{const v=JSON.parse(event.data);if(v.method==='Runtime.exceptionThrown')bugs.push(v.params?.exceptionDetails?.exception?.description??v.params?.exceptionDetails?.text);if(v.id&&pending.has(v.id)){pending.get(v.id)(v);pending.delete(v.id);}});
 const cdp=async(method,params={})=>{
  const id=++seq;let timer;
  try{return await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>{pending.delete(id);reject(Error('cdp_timeout'));},3000);
   pending.set(id,r=>r.error?reject(Error('cdp_request_failed')):resolve(r.result));ws.send(JSON.stringify({id,method,params}));
  });}finally{clearTimeout(timer);}
 };
 const e=async expression=>(await cdp('Runtime.evaluate',{expression,returnByValue:true})).result.value;
 const click=label=>e(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(label)}&&b.getClientRects().length);if(!b)return false;b.click();return true})()`);
 await cdp('Runtime.enable');
 await cdp('Emulation.setDeviceMetricsOverride',{width:400,height:840,deviceScaleFactor:1,mobile:true});
 await cdp('Page.navigate',{url:'http://127.0.0.1:'+endpoint.address().port+'/autonomous?project=fixture#work-chat'});
 try{await waitFor(()=>e("(()=>{const el=document.querySelector('#workChatPeople [data-member-id=dev]');if(!el)return false;el.click();return true})()"));}catch(err){console.error(JSON.stringify({seen,misses,bugs,diagnostic:await e("({url:location.href,classes:document.body.className,page:document.body.innerText.slice(-600)})")}));throw err;}
 await waitFor(()=>click('查看截图审批'));
 assert.equal(await e("document.querySelector('dialog[open]').textContent.includes('接收开发')"),true);
 assert.equal(await e("document.body.textContent.includes('wrong.png')"),false);
 assert.equal(decisions.length,0);
 await waitFor(()=>click('授权转发'));
 await waitFor(()=>e("document.querySelector('dialog[open] [role=status]')?.textContent.includes('审批未发送消息')"));
 assert.deepEqual(decisions,[{projectKey:'fixture',action:'decideScreenshotReview',artifactId:'artifact',reviewId:'review',expectedDigest:r.digest,decision:'approve'}]);
 await waitFor(()=>click('关闭'));
 await waitFor(()=>e("document.querySelector('[aria-label=截图转发审批]')?.textContent.includes('已授权')"));
 console.log(JSON.stringify({state:'isolated_screenshot_approval_browser_verified',mobileWidth:400,decisions:1,messagesSent:0,productionChanged:false}));
}finally{
 ws?.close();
 if(child&&child.exitCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit'),sleep(1600)]);}
 endpoint.close();endpoint.closeAllConnections();await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:80});
}
