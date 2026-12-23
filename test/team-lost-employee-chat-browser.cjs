const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web'),projectKey='ai-team-lab',memberId='synthetic',providerProjectId='g-p-'+'a'.repeat(32);
const projectChatBinding={providerProjectId,providerProjectName:'AI-Team-Lab',projectName:'AL Lab'};
let state='idle',generation=1,health='missing',retry=false,waiting=false,initializing=false;const actions=[];
const member=()=>({id:memberId,role:'developer',name:'Synthetic lost Chat fixture',generation,state,chatBinding:{state:generation===1||initializing?'bound':'unbound'},...(initializing?{enrollmentStatus:{state:'onboarding_running'}}:{})});
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let body='';for await(const c of req)body+=c;const q=JSON.parse(body);actions.push(q);
  let data={};
  if(q.action==='dashboard')data={projects:[{projectKey,label:'AI-Team-Lab',chatProjectLinked:true,members:[member()],scheduler:{automatic:false}}]};
  if(q.action==='talentCatalog')data={templates:[]};
  if(q.action==='teamTemplates')data={templates:[],talent:[],catalog:[]};
  if(q.action==='board')data={projectChatBinding,members:[member()],tasks:[],scheduler:{automatic:false},operatorControls:{},productRequests:[],roleProfiles:[],onboarding:[],chatCreations:(retry||waiting)?[{memberId,generation:3,state:retry?'not_submitted':'uncertain',requestId:'11111111-2222-3333-4444-555555555555'}]:[],replacementEnrollmentNodes:{[memberId]:'m1 pro'},lostEmployeeChatReplacementEnabled:true,employeeEnrollmentAvailable:true};
  if(q.action==='reconcileEmployeeChatCreation'){await new Promise(r=>setTimeout(r,750));data={state:'uncertain'};}
  if(q.action==='reconcileEmployeeInitialization'){assert.deepEqual(Object.keys(q).sort(),['action','generation','memberId','projectKey']);data={ready:false};}
  if(q.action==='getChatProject')data={mapping:projectChatBinding};
  if(q.action==='listEmployeeChats')data=[];
  if(q.action==='readEmployeeBindingHealth')data={projectKey,members:[{memberId,generation,state:health}]};
  if(q.action==='employeeProviderNodeOptions')data={selected:{state:'pilot_bound',nodeId:'i7',revision:1,workChatEnabled:true},nodes:[{id:'i7',label:'mac i7',selectable:true}],idle:true,workChatConfigurable:true};
  if(q.action==='lostEmployeeChatNodeOptions')data={configurable:true,preferredNodeId:'i7',nodes:[{id:'i7',label:'mac i7',selectable:true},{id:'m1',label:'m1 pro',selectable:true},{id:'offline',label:'Offline',selectable:false}]};
  if(q.action==='prepareLostEmployeeChatReplacement'){
   assert.equal(q.confirm,true);assert.equal(q.useDefaultProvider,false);assert.equal(q.replacementNodeId,'m1');assert.equal(q.expectedGeneration,1);assert.equal(health,'missing');state='replacement_pending';generation=2;data={memberId,generation,state,chatCreated:false};
  }
  res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify(data));
 }
 const file=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname);
 if(!fs.existsSync(path.join(base,file)))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8'});
 res.end(fs.readFileSync(path.join(base,file),'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const executablePath=process.env.QA_CHROME_EXECUTABLE;
 const browser=await chromium.launch(executablePath?{executablePath}:{});
 try{
  for(const viewport of [{width:1200,height:900},{width:390,height:844}]){
   generation=1;state='idle';health='missing';const page=await browser.newPage({viewport});const errors=[];page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project='+projectKey+'#people');
   try{await page.getByRole('button',{name:'员工详情',exact:true}).click();}catch(e){console.error({errors,actions:actions.map(x=>x.action),body:(await page.locator('body').innerText()).slice(0,700)});throw e;}
   const detail=page.locator('#employeeDetail');
   await detail.getByRole('heading',{name:'Synthetic lost Chat fixture'}).waitFor();
   const close=detail.getByRole('button',{name:'关闭员工详情'});await close.waitFor();
   const header=await detail.locator('.employee-detail-header').boundingBox(),button=await close.boundingBox();
   assert.ok(button.x>header.x+header.width/2);
   const config=detail.locator('summary').filter({hasText:/^能力与技能(?: · \d+ 项内置方法)?$/});await config.waitFor();assert.equal(await config.locator('..').getAttribute('open'),null);
   await detail.getByRole('button',{name:'切换节点',exact:true}).waitFor();
   await detail.getByText('会话失联',{exact:true}).waitFor();
   assert.equal(await detail.getByRole('button',{name:'切换节点',exact:true}).isDisabled(),true);
   await detail.getByText('原会话已失联，请先重新绑定。',{exact:true}).waitFor();
   const dialogBox=await detail.boundingBox();assert.ok(dialogBox.x>=0&&dialogBox.x+dialogBox.width<=viewport.width);
   if(process.env.QA_MODAL_SCREENSHOTS)await page.screenshot({path:process.env.QA_MODAL_SCREENSHOTS+'/employee-modal-'+viewport.width+'.png'});
   await page.mouse.click(2,2);await detail.waitFor({state:'hidden'});
   await page.getByRole('button',{name:'员工详情',exact:true}).click();
   await detail.getByRole('button',{name:'重新绑定',exact:true}).click();await detail.getByText(/原工作聊天节点：mac i7/).waitFor();
   await detail.getByRole('button',{name:'取消',exact:true}).click();assert.equal(actions.some(a=>a.action==='createEmployeeChat'),false);
   await detail.getByRole('button',{name:'重新绑定',exact:true}).click();const chooser=detail.getByRole('combobox',{name:'新会话 Provider 节点'});await chooser.waitFor();assert.equal(await chooser.inputValue(),'i7');await chooser.selectOption('m1');
   await detail.getByRole('button',{name:'确认解除失联绑定'}).click();
   const create=detail.getByRole('button',{name:'创建新会话并重新入职',exact:true});await create.click();
   await page.getByRole('button',{name:'创建并重新入职',exact:true}).waitFor();await page.getByText(/在所选节点「m1 pro」创建一个新会话/).waitFor();
   assert.equal(actions.some(a=>a.action==='createEmployeeChat'),false);assert.deepEqual(errors,[]);await page.close();
  }
  generation=1;state='idle';health='unverified';const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project='+projectKey+'#people');
  await page.getByRole('button',{name:'员工详情',exact:true}).click();
  await page.locator('#employeeDetail').getByText('暂无法核验',{exact:true}).waitFor();
  assert.equal(await page.locator('#employeeDetail').getByRole('button',{name:'重新绑定',exact:true}).count(),0);
  await page.close();
  health='verified';const readyPage=await browser.newPage({viewport:{width:390,height:844}});
  await readyPage.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project='+projectKey+'#people');
  await readyPage.getByRole('button',{name:'员工详情',exact:true}).click();
  const readyDialog=readyPage.locator('#employeeDetail'),change=readyDialog.getByRole('button',{name:'切换节点',exact:true}),explicitSelect=readyDialog.getByRole('combobox',{name:'工作聊天节点'});
  assert.equal(await explicitSelect.isVisible(),false);
  await change.click();await explicitSelect.waitFor();assert.equal(await change.getAttribute('aria-expanded'),'true');
  assert.equal(await readyDialog.getByRole('checkbox',{name:'用所选节点处理此员工的文字工作聊天'}).count(),0);
  await change.click();assert.equal(await explicitSelect.isVisible(),false);
  await readyPage.close();generation=2;state='replacement_pending';retry=true;
  const retryPage=await browser.newPage({viewport:{width:390,height:844}});
  await retryPage.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project='+projectKey+'#people');
  await retryPage.getByRole('button',{name:'员工详情',exact:true}).click();
  await retryPage.getByRole('combobox',{name:'重试使用的 Provider 节点'}).selectOption('m1');
  await retryPage.locator('#employeeDetail').getByRole('button',{name:'重新创建并入职',exact:true}).click();
  await retryPage.getByRole('button',{name:'创建并重新入职',exact:true}).waitFor();
  assert.equal(actions.some(a=>a.action==='retryUnsubmittedEmployeeChat'),false);
  await retryPage.close();
  assert.equal(actions.filter(a=>a.action==='prepareLostEmployeeChatReplacement').length,2);
  retry=false;waiting=true;
  for(const viewport of [{width:1200,height:900},{width:390,height:844}]){
   const w=await browser.newPage({viewport});
   await w.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project='+projectKey+'#people');
   const card=w.locator('#members .employee-card'),feed=card.locator('.team-async-feedback');
   await feed.getByText('等待会话回执',{exact:true}).waitFor();
   assert.equal(await feed.getAttribute('role'),'status');assert.equal(await feed.getAttribute('aria-live'),'polite');
   assert.equal(await card.getByRole('button',{name:'继续入职'}).isDisabled(),true);
   await feed.locator('time').waitFor({timeout:8000});
   assert.equal(await w.locator('#teamEnrollmentPollStatus').count(),0);
   assert.equal(actions.some(a=>a.action==='createEmployeeChat'||a.action==='retryUnsubmittedEmployeeChat'),false);
   await w.close();
  }
  waiting=false;initializing=true;generation=3;state='idle';health='unverified';
  for(const viewport of [{width:1200,height:900},{width:390,height:844}]){
   const w=await browser.newPage({viewport});
   await w.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project='+projectKey+'#people');
   const card=w.locator('#members .employee-card');
   await card.getByText('已登记 · 初始化中',{exact:true}).waitFor();
   await card.getByText('正在初始化／等待原回执',{exact:true}).waitFor();
   assert.equal(await card.getByRole('button',{name:'继续入职'}).count(),0);
   await w.waitForTimeout(3000);
   assert.equal(actions.some(a=>a.action==='reconcileEmployeeInitialization'),true);
   assert.equal(actions.some(a=>a.action==='advanceEmployeeChatEnrollment'),false);
   await w.close();
  }
  console.log('PASS: scoped mobile/desktop enrollment feedback, no duplicate action, rebind choice, separate retry consent, existing ACK under busy Provider');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});

