const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web'),actions=[];
const projectKey='fixture',memberId='qa';
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let body='';for await(const c of req)body+=c;
  const q=JSON.parse(body);actions.push(q);
  let data={};
  if(q.action==='dashboard')data={projects:[{projectKey,label:'Fixture',members:[],scheduler:{automatic:false}}]};
  if(q.action==='board')data={members:[],tasks:[],operatorControls:{},productRequests:[],roleProfiles:[],onboarding:[]};
  if(q.action==='talentCatalog')data={templates:[]};
  if(q.action==='teamTemplates')data={templates:[],talent:[],catalog:[]};
  if(q.action==='listChatRegistry')data={projects:[{projectKey,label:'QA 项目',rows:[{memberId,name:'Test Employee',generation:3,writerNodeLabel:'mac i7',localBusy:false}]}]};
  if(q.action==='readEmployeeChatRegistry'){
   assert.deepEqual(q,{projectKey,action:'readEmployeeChatRegistry',memberId,expectedGeneration:3});
   data={state:'registered',writerNodeId:'i7',nodes:[{id:'i7',label:'mac i7',connection:'verified',scope:'verified',activity:'idle',checkedAt:Date.now()},{id:'m1',label:'m1 pro',connection:'verified',scope:'verified',activity:'unknown',checkedAt:Date.now()}]};
  }
  res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify(data));
 }
 const file=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname);
 const candidate=path.join(base,file);
 if(!fs.existsSync(candidate))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8'});
 res.end(fs.readFileSync(candidate,'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE});
 try{
  for(const viewport of [{width:1200,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport});const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project='+projectKey+'#providers');
   await page.getByRole('heading',{name:'Chat 注册中心'}).waitFor();
   assert.equal(actions.filter(x=>x.action==='readEmployeeChatRegistry').length,viewport.width===1200?0:1);
   await page.getByRole('button',{name:'查看已登记会话'}).click();
   await page.getByText('QA 项目 · 1 个会话',{exact:true}).click();
   await page.getByText('写入节点：mac i7',{exact:true}).waitFor();
   await page.getByRole('button',{name:'核对节点'}).click();
   await page.getByText('mac i7 · 写入节点',{exact:true}).waitFor();
   await page.getByText('m1 pro · 仅观察',{exact:true}).waitFor();
   await page.getByText('连接就绪 · 会话归属已核对 · 活动未知',{exact:true}).waitFor();
   assert.equal(await page.locator('#chatRegistryList time').count(),2);assert.deepEqual(errors,[]);
   await page.close();
  }
  assert.ok(actions.every(x=>['dashboard','board','talentCatalog','teamTemplates','providerConnectionStatus','providerNodeSignals','listChatRegistry','readEmployeeChatRegistry'].includes(x.action)));
  console.log('PASS: protected two-node registry UX, on-demand observation only, desktop/mobile');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
