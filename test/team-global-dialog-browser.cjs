const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../console/web');
const html='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/team.css"><link rel="stylesheet" href="/team-mobile-controls.css"><body class="autonomous"><main style="height:2200px"><p id="marker" style="margin-top:650px">background</p><dialog id="dialogA" style="height:720px"><h2>弹框 A</h2><div style="height:1100px">long content</div><button id="nested">Open nested</button></dialog><dialog id="dialogB"><h2>弹框 B</h2><p>Nested</p></dialog></main><script type="module">import {installTeamDialogs} from "/team-global-dialog.js";installTeamDialogs();window.qaReady=true;</script>';
const server=http.createServer((req,res)=>{if(req.url==='/')return res.writeHead(200,{'content-type':'text/html'}).end(html);const file=path.join(root,path.basename(req.url));if(!fs.existsSync(file))return res.writeHead(404).end();res.writeHead(200,{'content-type':file.endsWith('.js')?'text/javascript':'text/css'}).end(fs.readFileSync(file));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE});try{
 for(const [width,height,touch] of [[1240,850,false],[390,844,true],[320,650,true]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch});await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.waitForFunction(()=>window.qaReady);
  await page.evaluate(()=>scrollTo(0,700));await page.waitForTimeout(80);
  const before=await page.evaluate(()=>({y:scrollY,marker:document.querySelector('#marker').getBoundingClientRect().top}));assert(before.y>100);
  await page.evaluate(()=>document.querySelector('#dialogA').showModal());await page.waitForFunction(()=>document.documentElement.classList.contains('team-modal-open'));
  const d=page.locator('#dialogA'),bounds=await d.boundingBox();assert(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=height+1,JSON.stringify(bounds));
  const locked=await page.evaluate(()=>document.querySelector('#marker').getBoundingClientRect().top);
  assert(Math.abs(locked-before.marker)<3,JSON.stringify({width,before,locked}));
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await page.mouse.wheel(0,500);await page.waitForTimeout(200);
  assert(await d.evaluate(el=>el.scrollTop)>0);const closeBounds=await d.locator('[data-team-dialog-close]').boundingBox();assert(closeBounds.y>=bounds.y&&closeBounds.y+closeBounds.height<=bounds.y+bounds.height);
  await d.evaluate(el=>el.scrollTop=el.scrollHeight);await page.mouse.wheel(0,1200);await page.waitForTimeout(100);
  assert(Math.abs(await page.evaluate(()=>document.querySelector('#marker').getBoundingClientRect().top)-before.marker)<3);
  await page.evaluate(()=>document.querySelector('#dialogB').showModal());await page.waitForTimeout(80);
  await page.evaluate(()=>document.querySelector('#dialogB').close());await page.waitForFunction(()=>document.documentElement.classList.contains('team-modal-open'));
  await page.mouse.click(1,1);await page.waitForFunction(()=>!document.querySelector('#dialogA').open);
  await page.waitForFunction(()=>!document.documentElement.classList.contains('team-modal-open'));
  assert(Math.abs(await page.evaluate(()=>scrollY)-before.y)<3);
  console.log('PASS modal lock',width,touch?'touch':'pointer');await page.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exit(1)});
