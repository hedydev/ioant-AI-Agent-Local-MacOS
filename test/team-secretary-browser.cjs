const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web');const calls=[];let state='awaiting_review',flags={teamEnabled:false,mcpEnabled:false,revision:0,workerState:'not_observed',counts:{}};const row={id:'45970123-0d30-4d0a-ad98-00179cca73d2',revision:1,request_digest:'a'.repeat(64),actor_kind:'employee',actor_id:'dev',task_ref:'test-task',action:'reason.text',summary:'<img src=x onerror=alert(1)> synthetic only'};
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');if(u.pathname==='/api/team/operator'){
  let input='';for await(const c of req)input+=c;const q=JSON.parse(input);calls.push(q);let data={};
  if(q.action==='dashboard')data={projects:[{projectKey:'lab',label:'Lab',members:[],assistantAvailable:true}]};
  if(q.action==='secretaryDashboard')data={projects:[{projectKey:'lab',label:'Lab',settings:flags,rows:[{...row,state}],incidents:{scan:{checked_at:Date.now(),status:'checked'},chatDiagnostics:[{member:'dev-fixture',generation:1,node:'m1',state:'missing',missing_count:2,handoff:'old_work_unsettled',checked_at:Date.now()}],rows:[{code:'message_receipt_unverified',member:'dev-fixture',generation:1,state:'open',attempts:2}]}}]};
  if(q.action==='secretarySettings')data=flags;
  if(q.action==='board')data={members:[],tasks:[],operatorControls:{},scheduler:{automatic:false},productRequests:[]};
  if(q.action==='updateSecretarySettings'){assert.equal(q.projectKey,'lab');assert.equal(q.expectedRevision,flags.revision);flags={...flags,revision:flags.revision+1,teamEnabled:q.teamEnabled,mcpEnabled:q.mcpEnabled};data=flags;}
  if(q.action==='secretaryReview'){assert.deepEqual(q,{action:'secretaryReview',projectKey:'lab',id:row.id,expectedRevision:1,requestDigest:row.request_digest,approve:true});state='queued';}
  if(q.action==='talentCatalog'||q.action==='teamTemplates')data={templates:[]};
  res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(data));return;
 }
 const name=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname),file=path.join(base,name);if(!/^[\w.-]+$/.test(name)||!fs.existsSync(file))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html; charset=utf-8'}).end(fs.readFileSync(file,'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE});try{
 for(const width of [1240,390]){
  state='awaiting_review';flags={teamEnabled:false,mcpEnabled:false,revision:0,workerState:'not_observed',counts:{}};const page=await browser.newPage({viewport:{width,height:850}});page.setDefaultTimeout(8000);await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous#secretary');
  await page.getByText('待审核',{exact:true}).waitFor();assert.equal(await page.locator('#projectScopeBar').isVisible(),false);assert.equal(await page.locator('#secretaryRows img').count(),0);assert.ok(await page.getByText(row.summary,{exact:true}).isVisible());assert.ok(await page.getByText('消息回执未核实',{exact:true}).isVisible());assert.ok(await page.getByText(/待核实，不重复发送 · 回执查询 2 次/).isVisible());assert.equal(await page.locator('.secretary-incidents button').count(),0);assert.ok(await page.getByText('原节点连续两次未找到登记会话',{exact:true}).isVisible());assert.ok(await page.getByText(/原任务或执行锁未核对，禁止移交/).isVisible());
  await page.getByRole('button',{name:'批准任务',exact:true}).click();await page.locator('#teamGlobalConfirmation').waitFor();assert.equal(state,'awaiting_review');await page.locator('#teamGlobalConfirmation').getByRole('button',{name:'批准任务',exact:true}).click();await page.getByText('已排队',{exact:true}).waitFor();assert.equal(state,'queued');
  const mcp=page.getByRole('switch',{name:'MCP 复杂任务委派'});await mcp.click();await page.locator('#teamGlobalConfirmation').getByRole('button',{name:'开启',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#secretaryRows input[role=switch]:nth-of-type(1)')!==null);await page.waitForFunction(()=>[...document.querySelectorAll('#secretaryRows input[role=switch]')].some(i=>i.checked));assert.equal(flags.mcpEnabled,true);assert.equal(flags.teamEnabled,false);
  await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project=lab#people');const card=page.locator('#projectSecretaryCard');await card.getByText('Dot · CEO 助理').waitFor();assert.equal(await card.getByRole('switch',{name:'MCP 复杂任务委派'}).isChecked(),true);assert.equal(await card.getByRole('switch',{name:'项目 CEO 助理'}).isChecked(),false);
  await card.getByRole('switch',{name:'项目 CEO 助理'}).click();await page.locator('#teamGlobalConfirmation').getByRole('button',{name:'开启',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#projectSecretaryCard input[role=switch]')?.checked===true);assert.equal(flags.teamEnabled,true);assert.equal(flags.mcpEnabled,true);await page.close();
 }
 assert.equal(calls.filter(q=>q.action==='secretaryReview').length,2);console.log('PASS: global scoped secretary review, escaped content, desktop/mobile, exact revision/digest, no project picker');
 }finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exit(1);});
