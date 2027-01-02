const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const lead={id:'lead',role:'lead',state:'idle',name:'Lead · 技术负责人',generation:1};
const dev={id:'dev',role:'developer',state:'working',name:'Dev A',task_id:'build',generation:1};
const devB={id:'dev-b',role:'developer',state:'idle',name:'Dev B',generation:1};
const qa={id:'qa',role:'qa',state:'unbound',name:'QA',generation:1};
const members=[lead,dev,devB,qa],projects=[{projectKey:'fixture',label:'AI-Team-Lab · 演示',chatProjectLinked:true,members,scheduler:{automatic:false}},{projectKey:'other',label:'空办公室',chatProjectLinked:false,members:[]}];
const actions=[],base=path.join(__dirname,'../console/web');
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let body='';for await(const c of req)body+=c;
  const q=JSON.parse(body);actions.push(q.action);
  let data={};
  if(q.action==='dashboard')data={projects};
  if(q.action==='talentCatalog')data={templates:[]};
  if(q.action==='teamTemplates')data={templates:[],talent:[],catalog:[]};
  if(q.action==='board')data={projectChatBinding:q.projectKey==='fixture'?{providerProjectId:'fixture-project'}:null,members:q.projectKey==='fixture'?members:[],tasks:q.projectKey==='fixture'?[{id:'build',state:'running',title:'实现工作台',memberId:'dev'}]:[],
   recentBehavior:[{actorId:'operator',action:'plan.tasks.release',outcome:'completed',at:Date.now()}],
   scheduler:{automatic:false},operatorControls:{},productRequests:[],roleProfiles:[],onboarding:[],
   ...(q.projectKey==='fixture'?{recentMessages:[{id:'msg',sender:'lead',recipient:'dev-b',type:'question',created_at:Date.now()}],messageDeliveryEnabled:true,
    responseLanes:[{member:'dev-b',generation:1,kind:'message',work_key:'msg:msg',project:'fixture',state:'running'}]}:{})};
  res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify(data));
 }
 const file=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname);
 if(!fs.existsSync(path.join(base,file)))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8'});
 res.end(fs.readFileSync(path.join(base,file),'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});

(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const binary=process.env.ICON_QA_CHROMIUM_MODULE?(await import(process.env.ICON_QA_CHROMIUM_MODULE)).default:null;
 const browser=await chromium.launch(binary?{executablePath:await binary.executablePath(),args:binary.args}:{});
 const baseUrl='http://127.0.0.1:'+server.address().port+'/autonomous?project=fixture';
 const covered={dashboard:'projects',projects:'projects',overview:'active',talent:'talent',tasks:'tasks',
  'work-chat':'people',approvals:'approvals',people:'organization',knowledge:'knowledge',behavior:'history',
  providers:'providers',runtime:'runtime',execution:'settings',skills:'skills',permissions:'permissions',settings:'alert'};
 try{
  for(const viewport of [{width:1181,height:983},{width:390,height:844}]){
   const page=await browser.newPage({viewport});
   const errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.goto(baseUrl+'#dashboard');
   await page.locator('#dashboardMetrics .metric svg').first().waitFor();
   assert.equal(await page.locator('#dashboardMetrics .metric svg').count(),4);
   assert.deepEqual(await page.locator('.project-card .team-project-icon').evaluateAll(items=>items.map(el=>el.dataset.projectBinding)),['chatgpt','local']);
   for(const [route,icon] of Object.entries(covered)){
    await page.evaluate(key=>{location.hash=key;},route);
    const badge=page.locator('.workspace .team-module-icon[data-icon="'+icon+'"]:visible').first();
    await badge.waitFor({timeout:5000});
    assert.equal(await badge.getAttribute('aria-hidden'),'true');
    assert.ok(await badge.locator('path').getAttribute('d'));
   }
   await page.evaluate(()=>{location.hash='overview';});
   const cards=page.locator('#overviewMetrics .team-metric');
   await cards.first().waitFor();
   assert.deepEqual(await cards.locator('[data-icon]').evaluateAll(els=>els.map(el=>el.dataset.icon)),['people','active','review','completed']);
   assert.deepEqual(await cards.locator('strong').allTextContents(),['4','1','0','0']);
   assert.equal(await page.locator('.lobby-heading #summary').count(),0);
   assert.match(await page.locator('#schedulerState').textContent(),/自动调度未开启/);
   assert.equal(await page.locator('#schedulerState').getAttribute('href'),'#execution');
   assert.match(await page.locator('#recentBehavior').textContent(),/放行计划任务/);
   assert.doesNotMatch(await page.locator('#recentBehavior').textContent(),/plan.tasks.release/);
   assert.match(await page.locator('#teamMessageRows').textContent(),/提问/);
   assert.equal(await page.locator('[data-panel=overview]').getByText('实现工作台',{exact:false}).count(),1);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.equal(await page.locator('#currentName .team-project-icon').getAttribute('data-project-binding'),'chatgpt');
   assert.equal(await page.locator('#projectPickerIcon .team-project-icon').getAttribute('data-project-binding'),'chatgpt');
   await page.locator('#theme').evaluate(button=>button.click());
   assert.equal(await page.locator('body').getAttribute('data-theme'),'dark');
   const dark=await cards.first().locator('.team-module-icon').evaluate(e=>getComputedStyle(e).color);
   assert.equal(dark,'rgb(143, 188, 255)');
   if(process.env.ICON_QA_SCREENSHOT_DIR){
    fs.mkdirSync(process.env.ICON_QA_SCREENSHOT_DIR,{recursive:true});
    await page.locator('#theme').evaluate(button=>button.click());
    await page.screenshot({path:path.join(process.env.ICON_QA_SCREENSHOT_DIR,'workbench-'+viewport.width+'.png')});
   }
   await cards.nth(1).click();
   assert.equal(await page.locator('#memberState').inputValue(),'working');
   await page.locator('[data-panel=people]:visible').waitFor();
   assert.equal(await page.locator('#members .employee-card:visible').count(),1);
   await page.locator('#organizationTab').click();await page.locator('#teamOrganization .org-card').first().waitFor();
   await page.locator('#directoryTab').click();
   await page.locator('#memberState').selectOption('');
   await page.locator('#memberSearch').fill('QA');
   await page.locator('#members .employee-card:visible').getByRole('button',{name:'打开私聊'}).click();
   await page.locator('#workChatEmployee[aria-label="查看 QA 的员工详情"]').waitFor();
   if(viewport.width<=700)await page.locator('#workChatBack').click();
   await page.locator('#workChatSearch').fill('no match');
   await page.getByText('没有匹配的会话',{exact:true}).waitFor();
   await page.locator('#workChatSearch').fill('');
   await page.evaluate(()=>{location.hash='overview';});
   await cards.nth(2).click();
   assert.equal(await page.locator('#taskState').inputValue(),'review');
   await page.locator('#tasks').getByRole('button',{name:'清除筛选'}).click();
   if(viewport.width<=700)await page.locator('#taskState').selectOption('running');
   else await page.getByRole('button',{name:/进行中/}).first().click();
   assert.equal(await page.locator('#taskState').inputValue(),'running');
   assert.equal(await page.locator('#taskMetrics button[aria-pressed="true"]').count(),1);
   await page.evaluate(()=>{location.hash='work-chat';});
   await page.locator("[data-panel=work-chat]:visible").waitFor();
   assert.equal(await page.locator('.work-chat-thread .team-module-icon').count(),0);
   assert.equal(await page.locator('.team-module-icon .team-module-icon').count(),0);
   await page.evaluate(()=>{location.hash='overview';});
   await page.locator('#project').selectOption('other');
   await page.locator('#currentName .team-project-icon[data-project-binding=local]').waitFor();
   await page.locator('#projectPickerIcon .team-project-icon[data-project-binding=local]').waitFor();
   assert.deepEqual(errors,[]);
   await page.close();
  }
  assert.ok(actions.every(a=>/^(dashboard|board|talentCatalog|teamTemplates|projectSetupOptions|listProjectDocuments|listOwnerWorkChat|listPlanRooms|getChatProject|listEmployeeChats|listBehavior|providerConnectionStatus|providerNodeSignals|openclawExecutionStatus)$/.test(a)),JSON.stringify([...new Set(actions)]));
  console.log('PASS: 17 routes, desktop/mobile, dark palette, task filter, bound/local identity updates, no icon in the chat thread or writes');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
