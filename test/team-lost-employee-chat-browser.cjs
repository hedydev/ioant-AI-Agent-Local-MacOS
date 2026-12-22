const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web'),projectKey='ai-team-lab',memberId='synthetic',providerProjectId='g-p-'+'a'.repeat(32);
const projectChatBinding={providerProjectId,providerProjectName:'AI-Team-Lab',projectName:'AL Lab'};
let state='idle',generation=1,health='missing';const actions=[];
const member=()=>({id:memberId,role:'developer',name:'Synthetic lost Chat fixture',generation,state,chatBinding:{state:generation===1?'bound':'unbound'}});
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let body='';for await(const c of req)body+=c;const q=JSON.parse(body);actions.push(q);
  let data={};
  if(q.action==='dashboard')data={projects:[{projectKey,label:'AI-Team-Lab',chatProjectLinked:true,members:[member()],scheduler:{automatic:false}}]};
  if(q.action==='talentCatalog')data={templates:[]};
  if(q.action==='teamTemplates')data={templates:[],talent:[],catalog:[]};
  if(q.action==='board')data={projectChatBinding,members:[member()],tasks:[],scheduler:{automatic:false},operatorControls:{},productRequests:[],roleProfiles:[],onboarding:[],chatCreations:[],lostEmployeeChatReplacementEnabled:true,employeeEnrollmentAvailable:true};
  if(q.action==='getChatProject')data={mapping:projectChatBinding};
  if(q.action==='listEmployeeChats')data=[];
  if(q.action==='readEmployeeBindingHealth')data={projectKey,members:[{memberId,generation,state:health}]};
  if(q.action==='employeeProviderNodeOptions')data={selected:{state:'pilot_bound',nodeId:'i7',revision:1,workChatEnabled:true},nodes:[{id:'i7',label:'mac i7',selectable:true}],idle:true,workChatConfigurable:true};
  if(q.action==='prepareLostEmployeeChatReplacement'){
   assert.equal(q.confirm,true);assert.equal(q.useDefaultProvider,true);assert.equal(q.expectedGeneration,1);assert.equal(health,'missing');state='replacement_pending';generation=2;data={memberId,generation,state,chatCreated:false};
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
   const detail=page.locator('#employeeDetail');await detail.getByRole('button',{name:'重新绑定',exact:true}).click();await detail.getByText(/原工作聊天节点：mac i7/).waitFor();
   await detail.getByRole('button',{name:'取消',exact:true}).click();assert.equal(actions.some(a=>a.action==='createEmployeeChat'),false);
   await detail.getByRole('button',{name:'重新绑定',exact:true}).click();await detail.getByRole('checkbox',{name:'允许用项目默认入职连接创建替代会话'}).check();
   await detail.getByRole('button',{name:'确认解除失联绑定'}).click();
   const create=detail.getByRole('button',{name:'创建新会话并重新入职',exact:true});await create.click();
   await page.getByRole('button',{name:'创建并重新入职',exact:true}).waitFor();
   assert.equal(actions.some(a=>a.action==='createEmployeeChat'),false);assert.deepEqual(errors,[]);await page.close();
  }
  generation=1;state='idle';health='unverified';const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project='+projectKey+'#people');
  await page.getByRole('button',{name:'员工详情',exact:true}).click();
  await page.locator('#employeeDetail').getByText('暂无法核验',{exact:true}).waitFor();
  assert.equal(await page.locator('#employeeDetail').getByRole('button',{name:'重新绑定',exact:true}).count(),0);
  assert.equal(actions.filter(a=>a.action==='prepareLostEmployeeChatReplacement').length,2);
  console.log('PASS: lost Chat action, prior i7/default consent, separate creation confirmation, unknown hides action; desktop/mobile');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});

