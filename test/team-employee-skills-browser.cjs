const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const lead={id:'lead',role:'lead',state:'idle',name:'Lead · 技术负责人',generation:1};
const dev={id:'dev',role:'developer',state:'working',name:'Dev A',task_id:'build',generation:1};
const devB={id:'dev-b',role:'developer',state:'idle',name:'Dev B',generation:1};
const qa={id:'qa',role:'qa',state:'unbound',name:'QA',generation:1};
const members=[lead,dev,devB,qa],projects=[{projectKey:'fixture',label:'AI-Team-Lab · 演示',chatProjectLinked:true,members,scheduler:{automatic:false}},{projectKey:'other',label:'空办公室',chatProjectLinked:false,members:[]}];
const actions=[],writes=[];let profile={role:'developer',revision:1,responsibilities:'Developer duties',skills:[],requestedCapabilities:['git.read']};
const active={id:'example',version:'v1',active:true};
const base=path.join(__dirname,'../console/web');
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let body='';for await(const c of req)body+=c;
  const q=JSON.parse(body);actions.push(q.action);
  let data={};
  if(q.action==='dashboard')data={projects};
  if(q.action==='talentCatalog')data={templates:[]};
  if(q.action==='teamTemplates')data={templates:[],talent:[],catalog:[]};
  if(q.action==='saveRoleSkills'){
   writes.push(q);profile={...profile,revision:2,skills:q.skillIds};data=profile;
  }
  if(q.action==='readSkillVersion')data={...active,content:'# Fixture Rules\n- Check local tests'};
  if(q.action==='board')data={roleDetails:{developer:{label:'开发工程师',intro:'开发工程师详细角色介绍',outputs:'可核实的开发成果和验收记录',methods:[1,2,3].map(i=>({label:'方法 '+i,when:'应用场景 '+i,description:'详细方法说明。'.repeat(75)}))}},skills:[active,{id:'inactive',version:'v1',active:false}],roleProfiles:[profile],projectChatBinding:q.projectKey==='fixture'?{providerProjectId:'fixture-project'}:null,members:q.projectKey==='fixture'?members:[dev],tasks:q.projectKey==='fixture'?[{id:'build',state:'running',title:'实现工作台',memberId:'dev'}]:[],
   recentBehavior:[{actorId:'operator',action:'plan.tasks.release',outcome:'completed',at:Date.now()}],
   scheduler:{automatic:false},operatorControls:{saveRoleProfile:q.projectKey==='fixture',registerSkill:q.projectKey==='fixture',approveSkill:q.projectKey==='fixture'},productRequests:[],onboarding:[],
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
 const browser=await chromium.launch(binary?{executablePath:await binary.executablePath(),args:binary.args}:process.env.QA_CHROME_EXECUTABLE?{executablePath:process.env.QA_CHROME_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:{} );
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(6000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project=fixture#people');
  const detail=page.locator('#employeeDetail'),editor=page.locator('.role-skill-editor');
  const card=n=>page.locator('.employee-card').filter({hasText:n});
  async function expandSkills(){const section=detail.locator('details.employee-detail-extra').filter({has:page.locator('summary').filter({hasText:'能力与技能'})});await section.waitFor();if(!await section.evaluate(e=>e.open))await section.locator('summary').first().click();}
  await card('Dev A').getByRole('button',{name:'员工详情'}).click();await expandSkills();
  await detail.getByRole('button',{name:'配置岗位技能'}).click();
  assert.match(await editor.textContent(),/同岗位的 2 名员工/);
  assert.equal(await editor.getByRole('checkbox',{name:'inactive'}).count(),0);
  await editor.getByRole('button',{name:'查看文档'}).click();
  const doc=page.locator('.skill-document');
  await doc.getByText('Fixture Rules').waitFor();
  await doc.getByRole('button',{name:'查看 Markdown 原文'}).click();
  assert.match(await doc.locator('pre').textContent(),/# Fixture Rules/);
  await doc.getByRole('button',{name:'关闭'}).click();
  await editor.getByRole('checkbox',{name:'example'}).check();
  await editor.getByRole('button',{name:'保存岗位技能'}).click();
  await editor.waitFor({state:'hidden'});await expandSkills();
  await detail.getByText('example',{exact:true}).waitFor();
  assert.deepEqual(writes,[{projectKey:'fixture',action:'saveRoleSkills',role:'developer',expectedRevision:1,skillIds:['example']}]);
  await detail.getByRole('button',{name:'关闭'}).click();
  await card('Dev B').getByRole('button',{name:'员工详情'}).click();await expandSkills();
  await detail.getByText('example',{exact:true}).waitFor();
  await detail.getByRole('button',{name:'打开项目技能库'}).click();
  await page.getByText('登记 Markdown 版本').click();
  await page.locator('#skillMarkdownFile').setInputFiles({name:'fixture.md',mimeType:'text/markdown',buffer:Buffer.from('# Imported fixture')});
  await page.waitForFunction(()=>document.querySelector('#skillContent').value==='# Imported fixture');
  assert.ok(!actions.includes('registerSkill'));
  await page.locator('#project').selectOption('other');
  await page.evaluate(()=>{location.hash='people';});
  await card('Dev A').getByRole('button',{name:'员工详情'}).click();await expandSkills();
  assert.equal(await detail.getByRole('button',{name:'配置岗位技能'}).count(),0);
  await detail.getByText('此项目只读。').waitFor();
  assert.equal(writes.length,1);assert.deepEqual(errors,[]);
  for(const width of [1337,390,320]){
   const scrollPage=await browser.newPage({viewport:{width,height:width===1337?873:640}});
   await scrollPage.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project=fixture#people');
   const modal=scrollPage.locator('#employeeDetail'),body=modal.locator('#employeeDetailBody');
   await scrollPage.locator('.employee-card').filter({hasText:'Dev A'}).getByRole('button',{name:'员工详情'}).click();
   const section=modal.locator('details.employee-detail-extra').filter({hasText:'能力与技能'});
   await section.locator('summary').first().click();
   await section.locator('.role-method summary').first().click();
   const before=await body.evaluate(e=>({top:e.scrollTop,h:e.clientHeight,scroll:e.scrollHeight,clipped:[...e.children].filter(n=>n.scrollHeight>n.clientHeight+4&&getComputedStyle(n).overflowY==='hidden').length}));
   assert.ok(before.scroll>before.h,'long employee body must be scrollable at '+width);
   assert.equal(before.clipped,0,'expanded detail must not shrink and clip at '+width);
   const head=await modal.locator('.employee-detail-header').boundingBox();
   const box=await body.boundingBox();await scrollPage.mouse.move(box.x+box.width/2,box.y+box.height/2);await scrollPage.mouse.wheel(0,3000);
   await scrollPage.waitForFunction(()=>{let n=document.querySelector('#employeeDetailBody');return n.scrollTop>0;});
   const after=await modal.locator('.employee-detail-header').boundingBox();assert.ok(Math.abs(after.y-head.y)<2,'header stays fixed');
   await body.evaluate(e=>{e.scrollTop=e.scrollHeight;});
   assert.ok(await modal.getByRole('button',{name:'打开项目技能库'}).isVisible());
   const last=await modal.getByRole('button',{name:'打开项目技能库'}).boundingBox(),bounds=await body.boundingBox();
   assert.ok(last.y+last.height<=bounds.y+bounds.height+2,'bottom action actually inside scroll viewport at '+width);
   await modal.locator('#closeEmployeeDetail').click();await modal.waitFor({state:'hidden'});await scrollPage.close();
  }
  console.log('PASS: employee details, active-only choice, Markdown preview and local import, same-role refresh, read-only project');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
