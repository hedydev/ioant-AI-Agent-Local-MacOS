const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web');const calls=[];let enrolled=false,state='awaiting_review',flags={teamEnabled:false,mcpEnabled:false,revision:0,workerState:'not_observed',counts:{}};const row={id:'45970123-0d30-4d0a-ad98-00179cca73d2',revision:1,request_digest:'a'.repeat(64),actor_kind:'employee',actor_id:'dev',task_ref:'test-task',action:'reason.text',summary:'<img src=x onerror=alert(1)> synthetic only'};
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');if(u.pathname==='/api/team/operator'){
  let input='';for await(const c of req)input+=c;const q=JSON.parse(input);calls.push(q);let data={};
  if(q.action==='dashboard')data={projects:[{projectKey:'lab',label:'Lab',members:[],assistantAvailable:true}]};
  if(q.action==='secretaryDashboard')data={projects:[{projectKey:'lab',label:'Lab',settings:flags,rows:[{...row,state}],hr:{enabled:flags.teamEnabled,requests:[{id:'req',role:'qa',count:1,approved:true,slots:[{slot:0,memberId:'fixture',generation:0,action:flags.teamEnabled?(enrolled?'inspect_original_operation':'prepare_enrollment'):'paused'}]}],onboarding:[],incidents:[],successionReviews:[]},incidents:{scan:{checked_at:Date.now(),status:'checked'},chatDiagnostics:[{member:'dev-fixture',generation:1,node:'m1',state:'missing',missing_count:2,handoff:'old_work_unsettled',checked_at:Date.now()}],rows:[{code:'message_receipt_unverified',member:'dev-fixture',generation:1,state:'open',attempts:2},{code:'bridge_transport_unavailable',source:'provider_node',reference:'ordinary-0000000000000000',member:'ordinary-dev',generation:1,state:'node_recovered',attempts:0}]}}]};
  if(q.action==='advanceApprovedAssistantEnrollment'){assert.deepEqual(q,{action:'advanceApprovedAssistantEnrollment',projectKey:'lab',requestId:'req',slot:0,memberId:'fixture',expectedGeneration:0,confirm:true});enrolled=true;data={state:'reserved'};}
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
 for(const width of [1240,390,320])for(const colorScheme of ["light","dark"]){
  enrolled=false;state='awaiting_review';flags={teamEnabled:false,mcpEnabled:false,revision:0,workerState:'not_observed',counts:{}};const page=await browser.newPage({viewport:{width,height:850},colorScheme});page.setDefaultTimeout(8000);await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous#secretary');
  const details=page.locator('#secretaryDetails');
  const open=async mode=>{await page.locator('[data-secretary-mode="'+mode+'"]').click();await details.waitFor();};
  const close=async()=>{await details.locator('#closeSecretaryDetails').click();await details.waitFor({state:'hidden'});};
  await page.getByText('1 待审',{exact:true}).waitFor();assert.equal(await details.isVisible(),false);
  assert.equal(await page.locator('.ceo-shortcuts button').count(),4);for(const b of await page.locator('.ceo-shortcuts button').all()){const rect=await b.boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width+1);}
  assert.equal(await page.getByText(row.summary,{exact:true}).isVisible(),false);await open('hr');await page.getByText('招聘与入职 · CEO 助理',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'办理入职',exact:true}).count(),0);await close();
  await open('incidents');assert.ok(await page.getByText('消息回执未核实',{exact:true}).isVisible());
  assert.ok(await page.getByText(/待核实，不重复发送 · 回执查询 2 次/).isVisible());assert.equal(await page.locator('.secretary-incidents button').count(),0);
  assert.ok(await page.getByText('员工普通 Chrome 通道断开',{exact:true}).isVisible());assert.ok(await page.getByText(/Bridge 连接已恢复，账号仍待核验/).isVisible());
  assert.ok(await page.getByText('原节点连续两次未找到登记会话',{exact:true}).isVisible());assert.ok(await page.getByText(/原任务或执行锁未核对，禁止移交/).isVisible());
  assert.equal(await page.getByText(row.summary,{exact:true}).isVisible(),false);
  const modalBounds=await details.boundingBox();assert.ok(modalBounds.x>=0&&modalBounds.x+modalBounds.width<=width+1);
  await close();assert.equal(await page.locator('[data-secretary-mode=incidents]').evaluate(e=>document.activeElement===e),true);await open('inbox');await page.getByText('待审核',{exact:true}).waitFor();assert.equal(await page.locator('#projectScopeBar').isVisible(),false);assert.equal(await page.locator('#secretaryRows img').count(),0);assert.ok(await page.getByText(row.summary,{exact:true}).isVisible());assert.equal(await page.getByText('消息回执未核实',{exact:true}).isVisible(),false);
  await page.getByRole('button',{name:'批准任务',exact:true}).click();await page.locator('#teamGlobalConfirmation').waitFor();assert.equal(state,'awaiting_review');await page.locator('#teamGlobalConfirmation').getByRole('button',{name:'批准任务',exact:true}).click();await page.getByText('已排队',{exact:true}).waitFor();assert.equal(state,'queued');
  await close();await page.getByText('0 待审',{exact:true}).waitFor();await open('settings');
  assert.equal(await page.locator('#secretaryRows input[type=checkbox]').count(),0);
  await page.getByRole('button',{name:'配置能力',exact:true}).click();const dialog=page.locator('#secretaryCapabilities');await dialog.waitFor();
  assert.equal(await dialog.locator('input[type=checkbox]').count(),2);
  await dialog.locator('input[name=mcpEnabled]').check();await dialog.getByRole('button',{name:'取消',exact:true}).click();assert.equal(flags.mcpEnabled,false);
  await page.getByRole('button',{name:'配置能力',exact:true}).click();await dialog.locator('input[name=mcpEnabled]').check();
  assert.equal(flags.mcpEnabled,false);await dialog.getByRole('button',{name:'确认保存',exact:true}).click();await page.getByText('MCP 复杂任务委派：已开启',{exact:true}).waitFor();assert.equal(flags.mcpEnabled,true);assert.equal(flags.teamEnabled,false);
  await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project=lab#people');const card=page.locator('#projectSecretaryCard');await card.getByText('Dot · CEO 助理').waitFor();assert.equal(await card.locator('input[type=checkbox]').count(),0);await card.getByText('MCP 复杂任务委派：已开启',{exact:true}).waitFor();
  await card.getByRole('button',{name:'查看助理',exact:true}).click();await page.getByRole('button',{name:'配置能力',exact:true}).waitFor();assert.equal(flags.teamEnabled,false);
  await page.getByRole('button',{name:'配置能力',exact:true}).click();await dialog.locator('input[name=teamEnabled]').check();assert.equal(await dialog.locator('input[name=mcpEnabled]').isChecked(),true);
  const bounds=await dialog.boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width+1);
  await dialog.getByRole('button',{name:'确认保存',exact:true}).click();await page.getByText('项目 CEO 助理：已开启',{exact:true}).waitFor();assert.equal(flags.teamEnabled,true);assert.equal(flags.mcpEnabled,true);await close();await open('hr');await page.getByRole('button',{name:'办理入职',exact:true}).click();assert.equal(enrolled,false);await page.locator('#teamGlobalConfirmation').getByRole('button',{name:'确认',exact:true}).click();await page.getByRole('button',{name:'办理入职',exact:true}).waitFor({state:'hidden'});assert.equal(enrolled,true);await page.close();
 }
 assert.equal(calls.filter(q=>q.action==='secretaryReview').length,6);console.log('PASS: global scoped secretary review, escaped content, desktop/mobile, exact revision/digest, no project picker');
 }finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exit(1);});
