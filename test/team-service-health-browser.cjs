const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web');
const id='fixture',memberId='qa';let good=true,defaultGood=true,writeBlocked=false,badReason="browser_session_error",clockOffset=0,ordinaryEnabled=false,metricsAvailable=true;const requests=[];
const members=[{id:memberId,name:'Archived acknowledgment',state:'idle',role:'developer',generation:3,chatBinding:{state:'bound'},enrollmentStatus:{state:'ready'}}];
const native=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let body='';for await(const c of req)body+=c;
  const q=JSON.parse(body);requests.push(q);let data={};
  if(q.action==='dashboard')data={projects:[{projectKey:id,label:'QA',members,scheduler:{automatic:false}}]};
  if(q.action==='board')data={members,tasks:[],operatorControls:{},productRequests:[],roleProfiles:[],onboarding:[{ready:true,memberId,generation:3}],
   chatCreations:[{state:'complete',memberId,generation:3}],ownerWorkChatReady:{qa:true},ownerDmAttachmentReady:{}};
  const primary=defaultGood?{state:'verified',...(writeBlocked?{writeState:'reconciliation_required'}:{})}:{state:'unreachable',reason:'authorization_failed'};
  const nodes=[{id:'m1',label:'m1 pro',state:good?'verified':'account_unverified',...(!good?{reason:badReason}:{}),...(writeBlocked?{writeState:'reconciliation_required'}:{})},{id:'i7',label:'mac i7',state:'verified'}];
  const ordinaryProfiles=ordinaryEnabled?[{id:'ordinary-a',label:'m1 pro · ab',transport:'chrome_bridge',state:'account_unverified',reason:'bridge_connected_unverified'},{id:'ordinary-b',label:'m1 pro · Free QA',transport:'chrome_bridge',state:'unknown',reason:'bridge_not_observed'}]:[];
  const metrics={cpuPercent:42.4,memoryUsedBytes:24*2**30,memoryTotalBytes:32*2**30,diskUsedBytes:400*2**30,diskTotalBytes:460*2**30,diskAvailableBytes:33*2**30,diskPercent:93};
  const hostMetrics=[{id:'m1-host',label:'M1 Pro',state:'ok',observedAt:Date.now(),checkedAt:Date.now(),metrics},{id:'i7-host',label:'mac i7',state:metricsAvailable?'ok':'unavailable',observedAt:Date.now()-60000,checkedAt:Date.now(),metrics:metricsAvailable?{...metrics,cpuPercent:0,memoryUsedBytes:8*2**30,memoryTotalBytes:16*2**30,diskPercent:2}:null}];
  if(q.action==='providerNodeSignals')data={checkedAt:Date.now()+clockOffset,nodes,primary,ordinaryProfiles,hostMetrics};
  if(q.action==='providerConnectionStatus')data={checkedAt:Date.now()+clockOffset,configured:true,reachable:defaultGood,compatible:defaultGood,ready:defaultGood,primary,providerNodes:{nodes,ordinaryProfiles,hostMetrics,checkedAt:Date.now()+clockOffset}};
  if(q.action==='readEmployeeBindingHealth')data={projectKey:id,checkedAt:Date.now(),members:[{memberId,generation:3,state:good?'verified':'unverified'}]};
  if(q.action==='listOwnerWorkChat')data={messages:[]};
  if(q.action==='talentCatalog'||q.action==='teamTemplates')data={templates:[]};
  res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify(data));
 }
 const file=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname),candidate=path.join(base,file);
 if(!fs.existsSync(candidate))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8'});
 res.end(fs.readFileSync(candidate,'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{
 await new Promise(r=>native.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE});
 try{
  for(const width of [1200,390,320]){
   good=true;defaultGood=true;writeBlocked=false;badReason="browser_session_error";clockOffset=0;const page=await browser.newPage({viewport:{width,height:844}});
   await page.clock.install();await page.goto('http://127.0.0.1:'+native.address().port+'/autonomous?project=fixture#people');
   const strip=page.getByRole('navigation',{name:'服务健康状态'}),notice=page.locator('#serviceHealthNotice');
   const m1=strip.locator('a',{hasText:'m1 pro'});
   await m1.getByText('正常',{exact:true}).waitFor();
   assert.equal(await strip.locator('a').first().locator('strong').textContent(),'Black Relay');
   assert.equal(await notice.isVisible(),false);
   const primary=strip.locator('a',{hasText:'默认连接'});await primary.getByText('正常',{exact:true}).waitFor();
   await page.evaluate(()=>location.hash='providers');
   defaultGood=false;await page.locator('#checkChatDock').click();
   await page.locator('#chatDockStatus').getByText('默认连接授权失败',{exact:true}).waitFor();
   await primary.getByText('授权失败',{exact:true}).waitFor();
   await m1.getByText('正常',{exact:true}).waitFor();
   defaultGood=true;await page.locator('#checkChatDock').click();
   await primary.getByText('正常',{exact:true}).waitFor();
   writeBlocked=true;await page.locator('#checkChatDock').click();
   await primary.getByText('写入待核对',{exact:true}).waitFor();
   await m1.getByText('写入待核对',{exact:true}).waitFor();
   assert.equal(await strip.locator('a',{hasText:'mac i7'}).getByText('正常',{exact:true}).count(),1);
   writeBlocked=false;await page.locator('#checkChatDock').click();
   await primary.getByText('正常',{exact:true}).waitFor();
   await page.evaluate(()=>location.hash='people');
   good=false;await page.clock.fastForward(31000);
   await m1.getByText('浏览器不可用',{exact:true}).waitFor();
   await notice.getByText(/m1 pro · 浏览器不可用/).waitFor();
   await page.clock.fastForward(31000);await notice.waitFor({state:'hidden'});
   await page.getByRole('button',{name:'员工详情'}).click();
   const modal=page.locator('#employeeDetail');
   await modal.getByText('已入职 · 回执已确认',{exact:true}).waitFor();
   await modal.getByText('已入职 · 当前连接暂无法核验',{exact:true}).waitFor();
   await modal.locator('time[data-live-employee-checked]').waitFor();
   assert.equal(await modal.getByText(/可开始沟通/).count(),0);
   await modal.getByRole('button',{name:'关闭员工详情'}).click();
   await page.evaluate(()=>location.hash='work-chat');
   await page.locator('#workChatPeople [data-member-id=qa]').click();
   const draft=page.locator('#workChatDraft'),send=page.locator('#workChatSend');
   await draft.fill('保留这条测试草稿');assert.equal(await send.isDisabled(),true);if(width<=700){await page.locator('#workChatProviderWarning').getByText(/m1 pro · 浏览器不可用/).waitFor();assert.equal(await page.locator('#serviceHealthStrip').isVisible(),false);}
   assert.equal(await draft.inputValue(),'保留这条测试草稿');assert.equal(requests.filter(x=>x.action==='sendOwnerWorkChat').length,0);
   good=true;await page.clock.fastForward(76000);
   if(width<=700){await page.waitForFunction(()=>document.querySelector('#serviceHealthStrip')?.textContent.includes('m1 pro正常'));await page.locator('#workChatProviderWarning').waitFor({state:'hidden'});await draft.evaluate(el=>el.blur());}
   await m1.getByText('正常',{exact:true}).waitFor();await notice.getByText(/m1 pro 已恢复/).waitFor();
   assert.equal(await draft.inputValue(),'保留这条测试草稿');
   assert.equal(requests.filter(x=>x.action==='sendOwnerWorkChat').length,0);
   // A real health poll on a rolled-back wall clock must not keep showing green.
   good=false;badReason='login_required';clockOffset=-60000;await page.clock.fastForward(31000);
   await m1.getByText('需要重新登录',{exact:true}).waitFor();await notice.getByText(/m1 pro · 需要重新登录/).waitFor();
   assert.equal(await strip.locator('a',{hasText:'mac i7'}).getByText('正常',{exact:true}).count(),1);
   await page.evaluate(()=>location.hash='providers');await page.locator('#checkChatDock').click();
   await page.locator('#providerNodesList').getByText('m1 pro · 需要重新登录',{exact:true}).waitFor();
   badReason='connection_timeout';await page.locator('#checkChatDock').click();
   await page.locator('#providerNodesList').getByText('m1 pro · 连接超时',{exact:true}).waitFor();
   await m1.getByText('连接超时',{exact:true}).waitFor();
   badReason='cdp_disconnected';writeBlocked=true;await page.locator('#checkChatDock').click();
   await m1.getByText('浏览器 CDP 断开 · 写入待核对',{exact:true}).waitFor();
   await page.locator('#providerNodesList').getByText('m1 pro · 浏览器 CDP 断开 · 写入待核对',{exact:true}).waitFor();
   assert.equal(await strip.locator('a',{hasText:'mac i7'}).getByText('正常',{exact:true}).count(),1);
   good=true;writeBlocked=false;await page.locator('#checkChatDock').click();await m1.getByText('正常',{exact:true}).waitFor();
   const box=await strip.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1,JSON.stringify({box,width}));
   const resources=page.locator('#providerHostMetricsList');await resources.locator('.host-metrics-card').first().getByText('42.4%',{exact:true}).waitFor();
   assert.equal(await resources.locator('.host-metrics-card').count(),2);
   for(const card of await resources.locator('.host-metrics-card').all()){const b=await card.boundingBox();assert.ok(b.x>=0&&b.x+b.width<=width+1);}
   await resources.locator('.host-metrics-card').last().getByText('0%',{exact:true}).waitFor();
   metricsAvailable=false;await page.clock.fastForward(31000);
   await resources.locator('.host-metrics-card').last().getByText('暂不可达',{exact:true}).waitFor();
   assert.equal(await resources.locator('.host-metrics-card').last().getByText('--',{exact:true}).count(),3);
   assert.equal(await resources.locator('.host-metrics-card').first().getByText('42.4%',{exact:true}).count(),1);
   metricsAvailable=true;
   ordinaryEnabled=true;good=false;badReason='login_required';
   await page.locator('#checkChatDock').click();
   await page.locator('#providerNodesList').getByText('m1 pro · 需要重新登录',{exact:true}).waitFor();
   await page.locator('#ordinaryProviderProfilesList').getByText('m1 pro · ab · 已连接 · 账号待核验',{exact:true}).waitFor();
   await page.locator('#ordinaryProviderProfilesList').getByText('m1 pro · Free QA · 尚无精确连接证据',{exact:true}).waitFor();
   await strip.locator('a',{hasText:'m1 pro · ab · Chrome Bridge'}).getByText('已连接 · 账号待核验',{exact:true}).waitFor();
   assert.equal(await strip.locator('a',{hasText:'m1 pro · Provider API'}).getByText('需要重新登录',{exact:true}).count(),1);
   const mixedBox=await strip.boundingBox();assert.ok(mixedBox.x>=0&&mixedBox.x+mixedBox.width<=width+1);
   ordinaryEnabled=false;
   await page.close();
   // Initial persistent provider fault must survive opening a project from the global dashboard.
   if(width<=700){
    good=false;badReason='browser_session_error';clockOffset=0;
    const initial=await browser.newPage({viewport:{width,height:844}});
    await initial.goto('http://127.0.0.1:'+native.address().port+'/autonomous#dashboard');
    await initial.locator('#serviceHealthStrip').getByText('浏览器不可用',{exact:true}).waitFor();
    await initial.locator('#dashboardProjects .project-card').click();
    await initial.evaluate(()=>location.hash='work-chat');
    await initial.locator('#workChatPeople [data-member-id=qa]').click();
    await initial.locator('#workChatDraft').focus();
    await initial.locator('#workChatProviderWarning').getByText(/m1 pro · 浏览器不可用/).waitFor();
    await initial.close();
   }
  }
  console.log('PASS: top chips, deduped transition notice, historical vs live modal, guarded drafts, desktop/mobile');
 }finally{await browser.close();native.close();}
})().catch(e=>{console.error(e);process.exitCode=1;native.close();});
