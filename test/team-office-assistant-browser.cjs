const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web'),project='br15-office-fixture',calls=[];let state='working',assistantName='小跳蛙';
const members=[{id:'dev',name:'Dev fixture',role:'developer',state:'working',generation:1,chatBinding:{state:'bound'}}];
const board={members,tasks:[],scheduler:{automatic:false},operatorControls:{},productRequests:[],ownerWorkChatReady:{dev:true}};
const fixture=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://fixture');if(u.pathname==='/api/team/operator'){
 let input='';for await(const chunk of req)input+=chunk;const q=JSON.parse(input);calls.push(q.action);let data={};const now=Date.now();
 switch(q.action){case 'dashboard':data={projects:[{projectKey:project,label:'办公室测试',members}]};break;case 'board':data=board;break;
 case 'providerNodeSignals':data={checkedAt:now,nodes:[],primary:{state:'verified'}};break;case 'talentCatalog':case 'teamTemplates':data={templates:[]};break;
 case 'ceoRunnerStatus':data={observedAt:now,runnerActivity:state==='unknown'?{state:'working',taskId:'BR-15',step:'test',observedAt:now-31000}:['reported','idle'].includes(state)?null:{state,taskId:'BR-15',step:state==='waiting'?'receipt':'test',observedAt:now-16},reportedActivity:state==='reported'?{state:'working',task_id:'BR-15',note:'报告非实时',at:now-16}:null};break;
 case 'ceoWorkbenchList':data={observedAt:now,rows:[],activity:state==='reported'?{state:'working',task_id:'BR-15',note:'报告非实时',at:now-16}:state==='idle'?{state:'idle',task_id:null,note:'空闲',at:now-16}:null,runnerActivity:state==='unknown'||['reported','idle'].includes(state)?null:{state,taskId:'BR-15',step:state==='waiting'?'receipt':'test',observedAt:now-16}};break;
 case 'secretaryDashboard':data={projects:[]};break;
 }
 if(['ceoRunnerStatus','ceoWorkbenchList'].includes(q.action))data.assistantIdentity=assistantName?{displayName:assistantName,ageMs:5}:null;
 return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(data));}
 const name=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname),file=path.join(base,name);if(!/^[\w.-]+$/.test(name)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
 const type=file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html; charset=utf-8';res.writeHead(200,{'content-type':type}).end(fs.readFileSync(file,'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{await new Promise(r=>fixture.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE,args:['--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});
 try{for(const [width,renderer,reduced,theme] of [[1240,'three',false,'dark'],[390,'three',true,'light'],[320,'two',true,'dark'],[390,'two',false,'light']]){
  if(process.env.QA_OFFICE_RENDERER&&renderer!==process.env.QA_OFFICE_RENDERER)continue;state='working';assistantName='小跳蛙';const page=await browser.newPage({viewport:{width,height:850},deviceScaleFactor:width<700?2:1,isMobile:width<700,hasTouch:width<700,reducedMotion:reduced?'reduce':'no-preference'});page.setDefaultTimeout(12000);await page.addInitScript(t=>{localStorage.teamTheme=t;},theme);if(renderer==='two')await page.route('**/team-office-three-runtime.js',r=>r.abort());await page.clock.install();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+fixture.address().port+'/autonomous?project='+project+'#office');await page.locator('#projectOfficeMode').waitFor();assert.equal(await page.locator('body').getAttribute('data-theme'),theme);await page.waitForFunction(r=>document.querySelector('.office-stage')?.dataset.officeRenderer===r,renderer);const c=page.locator(renderer==='three'?'.office-three-canvas':'#projectOfficeMode canvas:not([hidden])').first();await page.waitForFunction(r=>document.querySelector(r)?.dataset.officeAssistantState==='working',renderer==='three'?'.office-three-canvas':'#projectOfficeMode canvas:not([hidden])');await page.waitForFunction(r=>{const c=document.querySelector(r);return c?.dataset.officeAssistantTyping==='true'&&Number(c.dataset.officeTypingActors)===1;},renderer==='three'?'.office-three-canvas':'#projectOfficeMode canvas:not([hidden])');assert.equal(await c.getAttribute('data-office-assistant-screen'),'true');assert.equal(await c.getAttribute('data-office-lit-desk-screens'),'1');await c.scrollIntoViewIfNeeded();
  if(renderer==='three'){
   const [side,cx,cz,span]=(await c.getAttribute('data-office-bounds')).split(',').map(Number);assert.ok(side>=13);
   // Browser pointer gestures: real pinch, then single-finger pan at high zoom.
   await c.evaluate(el=>{const send=(name,id,x,y)=>el.dispatchEvent(new PointerEvent(name,{pointerId:id,pointerType:'touch',clientX:x,clientY:y,bubbles:true}));send('pointerdown',71,100,160);send('pointerdown',72,150,160);send('pointermove',72,390,160);send('pointerup',71,100,160);send('pointerup',72,390,160);});
   await page.waitForFunction(()=>Number(document.querySelector('.office-three-canvas').dataset.officeCamera.split(',')[4])>=5.4);
   const before=(await c.getAttribute('data-office-camera')).split(',').map(Number);
   await c.evaluate(el=>{
    const [az,ev,px,pz,zoom]=el.dataset.officeCamera.split(',').map(Number),[,cx,cz,span]=el.dataset.officeBounds.split(',').map(Number),[fx,fz]=el.dataset.officeAssistantLocation.split(',').map(Number);
    const amount=span/el.clientHeight/zoom,dx=(-(fx-cx-px)*Math.cos(az)+(fz-cz-pz)*Math.sin(az))/amount,dy=(-(fx-cx-px)*Math.sin(az)-(fz-cz-pz)*Math.cos(az))*Math.sin(ev)/amount;
    const send=(name,x,y)=>el.dispatchEvent(new PointerEvent(name,{pointerId:73,pointerType:'touch',clientX:x,clientY:y,bubbles:true}));
    send('pointerdown',100,180);send('pointermove',100+dx,180+dy);send('pointerup',100+dx,180+dy);
   });
   await page.waitForFunction(()=>{const a=document.querySelector('.office-three-canvas').dataset.officeAssistantPoint.split(',').map(Number);return Math.abs(a[0]-.5)<.12&&Math.abs(a[1]-.5)<.2;});
   const after=(await c.getAttribute('data-office-camera')).split(',').map(Number);assert.ok(Math.hypot(after[2]-before[2],after[3]-before[3])>2);assert.ok(Math.abs(after[0]-before[0])<.01);
   if(process.env.QA_OFFICE_SCREENSHOTS)await page.screenshot({timeout:35000,path:process.env.QA_OFFICE_SCREENSHOTS+`/zoom-frog-${width}.png`});
   // Pan to the far square corner, beyond the previous fixed ±5 limit.
   await c.evaluate(el=>{
    const [az,ev,px,pz,zoom]=el.dataset.officeCamera.split(',').map(Number),[side,,,span]=el.dataset.officeBounds.split(',').map(Number);
    const tx=side/2-1,tz=-side/2+1,amount=span/el.clientHeight/zoom,dx=(-(tx-px)*Math.cos(az)+(tz-pz)*Math.sin(az))/amount,dy=(-(tx-px)*Math.sin(az)-(tz-pz)*Math.cos(az))*Math.sin(ev)/amount;
    const send=(name,x,y)=>el.dispatchEvent(new PointerEvent(name,{pointerId:74,pointerType:'touch',clientX:x,clientY:y,bubbles:true}));
    send('pointerdown',100,180);send('pointermove',100+dx,180+dy);send('pointerup',100+dx,180+dy);
   });
   await page.waitForFunction(()=>{const a=document.querySelector('.office-three-canvas').dataset.officeCamera.split(',').map(Number);return a[2]>5&&a[3]<-5;});
   await page.locator('#officeZoom [data-office-center]').click();await page.waitForFunction(()=>Number(document.querySelector('.office-three-canvas').dataset.officeCamera.split(',')[4])===1);
  }
  if(renderer==='three'&&width===1240){
   const screens=await page.evaluate(async()=>{
    const T=await import('/three.module.min.js'),{createOfficeWorld}=await import('/team-office-three-world.js');
    const world=createOfficeWorld(T),model=world.build([],'dark'),e=model.entertainment;
    const pixels=()=>e.screens.map(s=>Array.from(s.ctx.getImageData(0,0,384,216).data).reduce((a,b,i)=>(a+(b*(i%97+1)))>>>0,0));
    e.update({movie:0,game:0},0,false);const still=pixels();e.update({movie:1,game:0},1400,false);const movie=pixels();
    e.update({movie:1,game:1},2800,false);const both=pixels();const fixedRevision=e.update({movie:1,game:1},4200,true);const fixed=pixels(),fixedFrames=e.screens.map(s=>s.last);const again=e.update({movie:1,game:1},9000,true);
    model.dispose();world.dispose();return {still,movie,both,fixed,fixedFrames,fixedRevision,again};
   });assert.notEqual(screens.movie[0],screens.still[0]);assert.equal(screens.movie[1],screens.still[1]);assert.notEqual(screens.both[1],screens.still[1]);assert.deepEqual(screens.fixedFrames,[0,0]);assert.equal(screens.fixedRevision,screens.again);
  }
  const [px,py]=(await c.getAttribute('data-office-assistant-point')).split(',').map(Number);let b=await c.boundingBox();assert.ok(px>0&&px<1&&py>0&&py<1,JSON.stringify({renderer,width,px,py}));const x=b.x+b.width*px,y=b.y+b.height*py;
  if(y<5||y>845){await c.evaluate((el,y)=>{const r=el.getBoundingClientRect(),goal=r.top+r.height*y;let node=el.parentElement;while(node&&node.scrollHeight<=node.clientHeight)node=node.parentElement;if(node)node.scrollBy(0,goal-innerHeight/2);else window.scrollBy(0,goal-innerHeight/2);},py);b=await c.boundingBox();}
  if(process.env.QA_OFFICE_SCREENSHOTS)await page.screenshot({timeout:35000,path:process.env.QA_OFFICE_SCREENSHOTS+`/frog-${width}-${renderer}.png`});
  if(renderer==='two'&&process.env.QA_OFFICE_SCREENSHOTS){
   const scroll=await c.evaluate(el=>{let node=el.parentElement;while(node&&node.scrollHeight<=node.clientHeight)node=node.parentElement;if(node){const y=node.scrollTop;node.scrollTop=node.scrollHeight;return y;}return null;});
   await page.screenshot({timeout:35000,path:process.env.QA_OFFICE_SCREENSHOTS+`/entertainment-${width}-two.png`});
   if(scroll!==null)await c.evaluate((el,y)=>{let node=el.parentElement;while(node&&node.scrollHeight<=node.clientHeight)node=node.parentElement;if(node)node.scrollTop=y;},scroll);
   b=await c.boundingBox();
  }
  await page.mouse.click(b.x+b.width*px,b.y+b.height*py);const d=page.locator('#officeAssistantDialog');await d.waitFor();await d.getByText('正在执行',{exact:true}).waitFor();await d.getByText('BR-15 · 测试',{exact:true}).waitFor();assert.equal(await page.locator('#officeChatDrawer').isVisible(),false);assert.equal(new URL(page.url()).hash,'#office');
  const box=await d.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1);assert.ok(box.y>=0&&box.y+box.height<=850+1);if(process.env.QA_OFFICE_EXTRA_SCREENSHOTS)await page.screenshot({timeout:35000,path:process.env.QA_OFFICE_SCREENSHOTS+`/frog-dialog-${width}-${renderer}.png`});
  state='waiting';assistantName='New Frog';await page.clock.fastForward(4500);await d.getByText('等待回执',{exact:true}).waitFor();await d.getByRole('heading',{name:'New Frog · CEO 助理'}).waitFor();await page.clock.runFor(100);await page.waitForFunction(()=>[...document.querySelectorAll('.office-stage canvas')].some(c=>c.dataset.officeAssistantName==='New Frog'));await page.waitForFunction(r=>document.querySelector(r)?.dataset.officeAssistantTyping==='false',renderer==='three'?'.office-three-canvas':'#projectOfficeMode canvas:not([hidden])');state='unknown';assistantName=null;await page.clock.fastForward(4500);await d.getByText('状态未知',{exact:true}).waitFor();await d.getByRole('heading',{name:'CEO 助理',exact:true}).waitFor();await page.clock.runFor(100);await page.waitForFunction(()=>[...document.querySelectorAll('.office-stage canvas')].some(c=>c.dataset.officeAssistantName==='CEO 助理'));await page.waitForFunction(r=>document.querySelector(r)?.dataset.officeAssistantState==='unknown',renderer==='three'?'.office-three-canvas':'#projectOfficeMode canvas:not([hidden])');
  await d.getByRole('button',{name:'关闭弹窗',exact:true}).click();const from=await c.getAttribute('data-office-assistant-location');await page.clock.runFor(3500);assert.equal(await c.getAttribute('data-office-assistant-location'),from,'unknown must not roam');state='idle';await page.clock.fastForward(13500);await page.clock.runFor(4200);const moved=await c.getAttribute('data-office-assistant-location');if(reduced){assert.equal(moved,from,'reduced motion must stay fixed');assert.equal(await c.getAttribute('data-office-assistant-screen'),'true');}else{assert.notEqual(moved,from,'verified idle may walk');assert.equal(await c.getAttribute('data-office-assistant-screen'),'false','away from the chair must switch off its screen');}if(process.env.QA_OFFICE_EXTRA_SCREENSHOTS)await page.screenshot({timeout:35000,path:process.env.QA_OFFICE_SCREENSHOTS+`/frog-walk-${width}-${renderer}.png`});const p2=(await c.getAttribute('data-office-assistant-point')).split(',').map(Number),b2=await c.boundingBox();await page.mouse.click(b2.x+b2.width*p2[0],b2.y+b2.height*p2[1]);await d.waitFor();await d.getByText('最近报告：空闲',{exact:true}).waitFor();
  state='reported';await d.getByRole('button',{name:'关闭弹窗',exact:true}).click();await page.clock.fastForward(13500);await page.waitForFunction(r=>{const c=document.querySelector(r);return c?.dataset.officeAssistantState==='reported'&&c.dataset.officeAssistantScreen==='true';},renderer==='three'?'.office-three-canvas':'#projectOfficeMode canvas:not([hidden])');
  const desk=(await c.getAttribute('data-office-assistant-desk-point')).split(',').map(Number);const db=await c.boundingBox();assert.ok(desk.every(v=>v>0&&v<1));await page.mouse.click(db.x+db.width*desk[0],db.y+db.height*desk[1]);await d.waitFor();await d.getByRole('button',{name:'关闭弹窗',exact:true}).click();
  await page.locator('#officeDirectoryButton').click();await page.getByRole('button',{name:'CEO 助理，查看状态'}).click();await d.waitFor();await d.getByText('最近报告：工作中',{exact:true}).waitFor();await d.getByRole('button',{name:'查看 CEO 助理工作台'}).click();await page.waitForFunction(()=>location.hash==='#secretary');assert.equal(await d.isVisible(),false);console.log('PASS '+width+' '+renderer+' direct scene hit, state/freshness, reduced-motion/viewport, keyboard-index and workbench link');assert.equal(errors.length,0,errors.join('\n'));await page.close();
 }assert.ok(calls.every(a=>['dashboard','board','providerNodeSignals','readEmployeeBindingHealth','listBehavior','talentCatalog','teamTemplates','ceoRunnerStatus','ceoWorkbenchList','secretaryDashboard','secretaryList','secretarySettings','readProviderNodeBindingHealth'].includes(a)),JSON.stringify([...new Set(calls)]));console.log('PASS only read-only actions; frog is not an employee or sender');}finally{await browser.close();fixture.close();}
})().catch(e=>{console.error(e);process.exitCode=1;fixture.close();});
