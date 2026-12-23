const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web');const calls=[];let state='awaiting_review';const row={id:'45970123-0d30-4d0a-ad98-00179cca73d2',revision:1,request_digest:'a'.repeat(64),actor_kind:'employee',actor_id:'dev',task_ref:'test-task',action:'reason.text',summary:'<img src=x onerror=alert(1)> synthetic only'};
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');if(u.pathname==='/api/team/operator'){
  let input='';for await(const c of req)input+=c;const q=JSON.parse(input);calls.push(q);let data={};
  if(q.action==='dashboard')data={projects:[{projectKey:'lab',label:'Lab',members:[]}]};
  if(q.action==='secretaryDashboard')data={projects:[{projectKey:'lab',label:'Lab',rows:[{...row,state}]}]};
  if(q.action==='secretaryReview'){assert.deepEqual(q,{action:'secretaryReview',projectKey:'lab',id:row.id,expectedRevision:1,requestDigest:row.request_digest,approve:true});state='queued';}
  if(q.action==='talentCatalog'||q.action==='teamTemplates')data={templates:[]};
  res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(data));return;
 }
 const name=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname),file=path.join(base,name);if(!/^[\w.-]+$/.test(name)||!fs.existsSync(file))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html; charset=utf-8'}).end(fs.readFileSync(file,'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE});try{
 for(const width of [1240,390]){
  state='awaiting_review';const page=await browser.newPage({viewport:{width,height:850}});page.setDefaultTimeout(8000);await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous#secretary');
  await page.getByText('待审核',{exact:true}).waitFor();assert.equal(await page.locator('#projectScopeBar').isVisible(),false);assert.equal(await page.locator('#secretaryRows img').count(),0);assert.ok(await page.getByText(row.summary,{exact:true}).isVisible());
  await page.getByRole('button',{name:'批准任务',exact:true}).click();await page.locator('#teamGlobalConfirmation').waitFor();assert.equal(state,'awaiting_review');await page.locator('#teamGlobalConfirmation').getByRole('button',{name:'批准任务',exact:true}).click();await page.getByText('已排队',{exact:true}).waitFor();assert.equal(state,'queued');await page.close();
 }
 assert.equal(calls.filter(q=>q.action==='secretaryReview').length,2);console.log('PASS: global scoped secretary review, escaped content, desktop/mobile, exact revision/digest, no project picker');
 }finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exit(1);});
