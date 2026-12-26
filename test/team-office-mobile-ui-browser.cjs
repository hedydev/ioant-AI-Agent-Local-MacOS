const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web'),projectKey='br-ui-fixture',actions=[];
const members=[
 {id:'dev',name:'Dev QA',role:'developer',state:'working',generation:1,chatBinding:{state:'bound'}},
 {id:'pending',name:'Not connected',role:'qa',state:'unbound',generation:1}
];
const board={members,tasks:[],scheduler:{automatic:false},operatorControls:{},productRequests:[],ownerWorkChatReady:{dev:true,pending:false},ownerDmAttachmentReady:{},ownerLeadProposalEnabled:false};
const fixture=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let input='';for await(const c of req)input+=c;const q=JSON.parse(input);actions.push(q.action);let data={};
  switch(q.action){
   case 'dashboard':data={projects:[{projectKey,label:'一个名称比较长的移动端测试项目',members}]};break;
   case 'board': data=board;break;
   case 'talentCatalog':case 'teamTemplates':data={templates:[]};break;
   case 'providerNodeSignals':data={checkedAt:Date.now(),nodes:[{id:'m1',label:'m1 pro',state:'verified'},{id:'i7',label:'mac i7',state:'verified'}],primary:{state:'verified'}};break;
   case 'readEmployeeBindingHealth':data={projectKey,checkedAt:Date.now(),members:[{memberId:'dev',generation:1,state:'verified'}]};break;
   case 'listOwnerWorkChat':data={memberId:q.memberId,generation:q.expectedGeneration,messages:Array.from({length:20},(_,i)=>({id:'fixture-'+i,body:'Visible QA message '+i,state:'complete',createdAt:Date.now()-1000*i,reply:'Verified fixture reply '+i}))};break;
   case 'sendOwnerWorkChat':throw Error('fixture must not send');
  }
  return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(data));
 }
 const file=path.join(base,u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname));
 if(!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
 const type=file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html; charset=utf-8';
 res.writeHead(200,{'content-type':type});res.end(fs.readFileSync(file,'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{
 await new Promise(r=>fixture.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE,args:['--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const urls='http://127.0.0.1:'+fixture.address().port+'/autonomous?project='+projectKey;
 try{
  for(const width of (process.env.QA_OFFICE_RENDERER==='three'?[]:[320,375,390,414,430,1240])){
   const isMobile=width<700,page=await browser.newPage({viewport:{width,height:820},deviceScaleFactor:isMobile?2:1,isMobile,hasTouch:isMobile,reducedMotion:'reduce'});
   page.setDefaultTimeout(9000);await page.route('**/team-office-three-runtime.js',r=>r.abort());
   await page.goto(urls+'#office');await page.locator('#projectOfficeMode').waitFor();
   await page.waitForFunction(()=>document.querySelector('.office-stage')?.dataset.officeRenderer==='two');
   // Click directly on a robot's workstation/canvas, not merely directory.
   const canvas=page.locator('#projectOfficeMode canvas:not([hidden])').first(),box=await canvas.boundingBox();
   const dimensions=await canvas.evaluate(c=>({w:c.clientWidth}));
   const logical=dimensions.w,pad=logical<390?10:16,gap=logical<390?8:12,cols=logical>=770?4:logical>=540?3:logical<265?1:2;
   const deskWidth=(logical-2*pad-gap*(cols-1))/cols;
   await page.mouse.click(box.x+pad+deskWidth/2,box.y+230);
   const drawer=page.locator('#officeChatDrawer');await drawer.waitFor();
   await drawer.getByText('Visible QA message 0',{exact:true}).waitFor();
   assert.equal(await drawer.locator('#workChatDraft').isVisible(),true,'composer missing '+width);
   assert.equal(await drawer.locator('#workChatSend').isVisible(),true,'send missing '+width);
   assert.equal(await drawer.locator('#workChatScroll').isVisible(),true);
   const scroll=drawer.locator('#workChatScroll'),composer=drawer.locator('#workChatForm');
   if(process.env.BR07_SCREENSHOTS&&width===390)await page.screenshot({path:process.env.BR07_SCREENSHOTS+'/office-chat-mobile.png'});
   const before=await composer.boundingBox();assert.ok(before.width>=(await drawer.boundingBox()).width-24,'composer must span drawer');
   await scroll.evaluate(s=>s.scrollTop=0);
   const after=await composer.boundingBox();assert.ok(Math.abs(before.y-after.y)<2,'composer moved with scroll');
   const d=await drawer.boundingBox();assert.ok(after.y+after.height<=d.y+d.height+1);
   await drawer.locator('#officeChatClose').click();await drawer.waitFor({state:'hidden'});
   await page.locator('#officeDirectoryButton').click();await page.locator('#officeDirectoryDialog').getByText('Not connected',{exact:false}).click();
   await drawer.waitFor();assert.equal(await drawer.locator('#workChatDraft').isVisible(),true);
   assert.equal(await drawer.locator('#workChatSend').isDisabled(),true);
   assert.match(await drawer.locator('#workChatStatus').textContent(),/未就绪|未启用/);
   await drawer.locator('#officeChatClose').click();
   for(const [trigger,id] of [['officeSummaryButton','officeSummaryDialog'],['officeDirectoryButton','officeDirectoryDialog'],['officeTasksButton','officeTaskDialog'],['officeApprovalButton','officeApprovalDialog'],['officeStereoButton','officeStereoDialog']]){
    await page.locator('#'+trigger).click();const dialog=page.locator('#'+id);await dialog.waitFor();
    const b=await dialog.boundingBox();assert.ok(b.x>=0&&b.y>=0&&b.x+b.width<=width+1&&b.y+b.height<=821,id+' out of bounds');
    await dialog.locator('[data-team-dialog-close]').click();await dialog.waitFor({state:'hidden'});
   }
   for(const theme of ['light','dark']){
    await page.evaluate(t=>document.body.dataset.theme=t,theme);
    for(const view of ['dashboard','projects','talent','secretary','providers','runtime','overview','approvals','work-chat','tasks','people','knowledge','behavior','skills','execution','permissions','settings']){
     await page.evaluate(v=>location.hash=v,view);
     await page.waitForFunction(v=>document.body.dataset.consoleView===v,view);
     const geo=await page.evaluate(()=>{let b=document.body,main=document.querySelector('.workspace>main'),header=document.querySelector('.workspace>header');const rect=e=>e.getBoundingClientRect().toJSON();return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,mainWidth:main.clientWidth,mainScroll:main.scrollWidth,main:rect(main),head:rect(header),menu:rect(document.querySelector('#menu')),project:rect(document.querySelector('#project')),theme:rect(document.querySelector('#theme')),projectVisible:!document.querySelector('#projectScopeBar').hidden,bodyScroll:b.scrollHeight};});
     assert.ok(geo.scrollWidth<=width+1,view+' root horizontal overflow '+width+' '+geo.scrollWidth);
     assert.ok(geo.main.y>=geo.head.bottom-1,view+' header overlaps contents '+width);
     if(isMobile&&geo.projectVisible){const center=x=>x.y+x.height/2;assert.ok(Math.abs(center(geo.menu)-center(geo.project))<=3&&Math.abs(center(geo.theme)-center(geo.project))<=3,view+' header controls stacked '+width);}
     assert.ok(geo.mainScroll<=geo.mainWidth+1,view+' content horizontal overflow '+width);
     if(isMobile&&view==='people'){
      const before=await page.locator('.workspace>header').boundingBox();
      await page.locator('.workspace>main').evaluate(m=>m.scrollTop=m.scrollHeight);
      const after=await page.locator('.workspace>header').boundingBox();
      assert.ok(Math.abs(before.y-after.y)<1&&Math.abs(before.height-after.height)<1,'header moved on content scroll');
      assert.equal(await page.evaluate(()=>document.scrollingElement.scrollTop),0);
      await page.locator('.workspace>main').evaluate(m=>m.scrollTop=0);
      // Synthetic safe-area edge case. Real devices supply env() values.
      await page.evaluate(()=>{document.body.style.setProperty('--team-safe-top','54px');document.body.style.setProperty('--team-safe-bottom','34px')});
      const safe=await page.evaluate(()=>({header:document.querySelector('.workspace>header').getBoundingClientRect().bottom,main:document.querySelector('.workspace>main').getBoundingClientRect().top,menu:document.querySelector('#menu').getBoundingClientRect().top}));
      assert.ok(safe.menu>=54&&safe.main>=safe.header-1,'safe-area overlap '+width);
      await page.evaluate(()=>{document.body.style.removeProperty('--team-safe-top');document.body.style.removeProperty('--team-safe-bottom')});
     }
     if(process.env.BR07_SCREENSHOTS&&width===390&&['dashboard','overview','work-chat','people','providers'].includes(view))await page.screenshot({path:process.env.BR07_SCREENSHOTS+'/'+theme+'-'+view+'.png'});
    }
   }
   console.log('Verified office chat, modals and 34 view/theme states at '+width);
   await page.close();
  }
  for(const width of (process.env.QA_OFFICE_RENDERER==='two'?[]:[390,1240])){
   const page=await browser.newPage({viewport:{width,height:820},deviceScaleFactor:width<700?2:1,reducedMotion:'reduce'});
   await page.goto(urls+'#office');await page.locator('#projectOfficeMode').waitFor();
   await page.waitForFunction(()=>document.querySelector('.office-stage')?.dataset.officeRenderer==='three');
   const canvas=page.locator('.office-three-canvas'),box=await canvas.boundingBox();
   await page.waitForFunction(()=>document.querySelector('.office-three-canvas')?.dataset.officeCamera);
   const point=await canvas.evaluate(async(c)=>{
    const T=await import('/three.module.min.js'),{officePlan}=await import('/team-office-voxel-kit.js');
    const L=officePlan([{id:'dev',state:'working',onboarded:true},{id:'pending',state:'unbound',onboarded:false}]);
    const w=c.clientWidth,h=c.clientHeight,aspect=w/h,[side,cx,cz,span]=c.dataset.officeBounds.split(',').map(Number);
    const [az,el,panX,panZ,zoom]=c.dataset.officeCamera.split(',').map(Number),R=Math.hypot(16,17,19);
    const camera=new T.OrthographicCamera(-span*aspect/(2*zoom),span*aspect/(2*zoom),span/(2*zoom),-span/(2*zoom),.1,180);
    camera.position.set(cx+panX+R*Math.cos(el)*Math.sin(az),R*Math.sin(el),cz+panZ+R*Math.cos(el)*Math.cos(az));camera.lookAt(cx+panX,.4,cz+panZ);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    const d=L.desks[0],p=new T.Vector3(d.x,.71,d.z+.64).project(camera);
    return {x:(p.x+1)/2,y:(1-p.y)/2};
   });
   await page.mouse.click(box.x+box.width*point.x,box.y+box.height*point.y);
   const drawer=page.locator('#officeChatDrawer');await drawer.waitFor();await drawer.getByText('Visible QA message 0',{exact:true}).waitFor();
   assert.equal(await drawer.locator('#workChatDraft').isVisible(),true);assert.equal(await drawer.locator('#workChatSend').isVisible(),true);
   console.log('Verified real 3D robot click to visible messages/composer at '+width);
   await page.close();
  }
  assert(!actions.includes('sendOwnerWorkChat'));
 }finally{await browser.close();fixture.close();}
})().catch(e=>{console.error(e);process.exitCode=1;fixture.close();});
