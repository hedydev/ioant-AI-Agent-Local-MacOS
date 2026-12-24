const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
(async()=>{
 const {openCeoWorkbench}=await import('../console/ceo-workbench-store.mjs');const db=openCeoWorkbench(':memory:');
 db.add({id:'BR-04',project:'Black Relay',title:'附件超时恢复',status:'待验收',priority:'P0',evidence:'<img src=x onerror=alert(1)> 原始回执保留'});
 db.add({id:'CD-12',project:'ChatDock',title:'会话编号',status:'待开发',priority:'P1',evidence:'待开发'});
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
  for(const width of [1240,390,320]){
   const page=await browser.newPage({viewport:{width,height:850}});
   page.setDefaultTimeout(8000);await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous#secretary');
   const rows=page.locator('#ceoRows');await rows.getByText('BR-04',{exact:true}).waitFor();assert.equal(await page.locator('#projectScopeBar').isVisible(),false);
   assert.ok(await page.locator('#ceoActivity').getByText('当前活动未知',{exact:true}).isVisible());
   await page.locator('#ceoSearch').fill('CD-12');assert.equal(await rows.locator('tr').count(),1);
   await page.locator('#ceoSearch').fill('');await rows.getByText('BR-04',{exact:true}).waitFor();
   await rows.locator('tr').filter({hasText:'BR-04'}).getByRole('button',{name:'详情 / 编辑'}).click();
   const dialog=page.locator('#ceoEdit');await dialog.waitFor();assert.equal(await dialog.locator('img').count(),0);
   await dialog.locator('#ceoPriority').selectOption(width===1240?'P1':'P0');await dialog.locator('#ceoState').selectOption('阻塞');await dialog.getByRole('button',{name:'保存',exact:true}).click();
   await rows.getByText('阻塞',{exact:true}).waitFor();await page.locator('#ceoFilter').selectOption('阻塞');assert.equal(await rows.locator('tr').count(),1);
   await page.locator('#ceoFilter').selectOption('');
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);assert.equal(overflow,false);
   await page.close();console.log('PASS viewport '+width);
  }
  assert.equal(calls.filter(q=>q.action==='ceoWorkbenchUpdate').length,3);
 }finally{await browser.close();await new Promise(r=>server.close(r));db.close();}
})().catch(e=>{console.error(e);process.exit(1);});
