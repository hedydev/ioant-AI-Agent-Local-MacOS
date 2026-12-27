const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
(async()=>{
 const {openCeoWorkbench}=await import('../console/ceo-workbench-store.mjs');const db=openCeoWorkbench(':memory:');
 db.add({id:'BR-04',project:'Black Relay',title:'附件超时恢复',status:'待验收',priority:'P0',evidence:'<img src=x onerror=alert(1)> 原始回执保留'});
 db.add({id:'CD-12',project:'ChatDock',title:'会话编号',status:'待开发',priority:'P1',evidence:'待开发'});
 db.add({id:'BR-01',project:'Black Relay',title:'历史完成',status:'已完成',priority:'P0',evidence:'完成'});
 db.add({id:'BR-02',project:'Black Relay',title:'暂停任务',status:'已暂停',priority:'P0',evidence:'暂停'});
 db.add({id:'BR-03',project:'Black Relay',title:'执行中的任务',status:'进行中',priority:'P3',evidence:'下一步：桌面复测。'});
 const base=path.join(__dirname,'../console/web'),calls=[];
 const server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://fixture');
  if(u.pathname==='/api/team/operator'){
   let data='',result={};for await(const c of req)data+=c;const q=JSON.parse(data);calls.push(q);
   if(q.action==='dashboard')result={projects:[]};
   if(q.action==='secretaryDashboard')result={projects:[]};
   if(q.action==='ceoWorkbenchList')result=db.list();
   if(q.action==='ceoRunnerStatus')result={runnerActivity:db.runner.observation(),observedAt:Date.now()};
   if(q.action==='ceoWorkbenchHistory')result=db.history(q.id);
   if(q.action==='ceoWorkbenchUpdate')result=db.update({id:q.id,expectedRevision:q.expectedRevision,patch:q.patch});
   if(q.action==='ceoWorkbenchAdd')result=db.add(q.row);
   res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(result));return;
  }
  const name=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname),file=path.join(base,name);
  if(!/^[\w.-]+$/.test(name)||!fs.existsSync(file))return res.writeHead(404).end();
  res.writeHead(200,{'content-type':name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html; charset=utf-8'}).end(fs.readFileSync(file,'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE});
 try{
  for(const [width,theme] of [1240,390,320].flatMap(width=>["light","dark"].map(theme=>[width,theme]))){
   const page=await browser.newPage({viewport:{width,height:850}});
   await page.addInitScript(t=>localStorage.teamTheme=t,theme);page.setDefaultTimeout(8000);await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous#secretary');
   const rows=page.locator('#ceoRows');await rows.getByText('BR-04',{exact:true}).waitFor();assert.equal(await page.locator('#projectScopeBar').isVisible(),false);
   assert.equal(await rows.locator('tr').count(),3);assert.equal(await rows.locator('tr').first().getAttribute('data-task-id'),'BR-03');
   assert.equal(await rows.getByText('BR-01',{exact:true}).count(),0);assert.equal(await rows.getByText('BR-02',{exact:true}).count(),0);
   await page.locator('[data-ceo-filter="done"]').click();assert.equal(await rows.locator('tr').count(),1);await rows.getByText('BR-01',{exact:true}).waitFor();
   await page.locator('#ceoFilter').selectOption('已暂停');await rows.getByText('BR-02',{exact:true}).waitFor();assert.equal(await rows.locator('tr').count(),1);
   await page.locator('[data-ceo-filter="active"]').click();await rows.getByText('BR-03',{exact:true}).waitFor();assert.equal(await rows.locator('tr').count(),1);
   await page.locator('[data-ceo-filter="pending"]').click();await page.locator('#ceoProjectFilter').selectOption('ChatDock');await rows.getByText('CD-12',{exact:true}).waitFor();assert.equal(await rows.locator('tr').count(),1);
   await page.locator('#ceoProjectFilter').selectOption('');await rows.getByText('桌面复测',{exact:true}).waitFor();
   assert.ok(await page.locator('#ceoActivity').getByText('当前活动未知',{exact:true}).isVisible());
   await page.locator('#ceoSearch').fill('CD-12');assert.equal(await rows.locator('tr').count(),1);
   await page.locator('#ceoSearch').fill('');await rows.getByText('BR-04',{exact:true}).waitFor();
   await rows.locator('tr').filter({hasText:'BR-04'}).getByRole('button',{name:'详情 / 编辑'}).click();
   const dialog=page.locator('#ceoEdit');await dialog.waitFor();assert.equal(await dialog.locator('img').count(),0);
   await dialog.locator('#ceoPriority').selectOption(width===1240?'P1':'P0');await dialog.locator('#ceoState').selectOption('阻塞');await dialog.getByRole('button',{name:'保存',exact:true}).click();
   await rows.getByText('阻塞',{exact:true}).waitFor();await page.locator('[data-ceo-filter="阻塞"]').click();assert.equal(await rows.locator('tr').count(),1);
   await page.locator('[data-ceo-filter="pending"]').click();
   assert.equal(await page.locator('body').getAttribute('data-theme'),theme);await page.evaluate(()=>{document.scrollingElement?.scrollTo(0,0);for(const n of document.querySelectorAll('main,[data-panel]'))n.scrollTop=0;});if(process.env.QA_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,'br23-'+width+'-'+theme+'.png')});
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);assert.equal(overflow,false);
   await page.close();console.log('PASS viewport '+width+' '+theme);
  }
  assert.equal(calls.filter(q=>q.action==='ceoWorkbenchUpdate').length,6);
 }finally{await browser.close();await new Promise(r=>server.close(r));db.close();}
})().catch(e=>{console.error(e);process.exit(1);});
