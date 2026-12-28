const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web'),projectKey='workstate-fixture';let state,actions=[];
const fixture=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let input='';for await(const c of req)input+=c;const q=JSON.parse(input);let data={};
  if(q.action==='dashboard')data={projects:[{projectKey,label:'测试项目',members:[],projectWorkState:state}]};
  if(q.action==='board')data={members:[],tasks:[],productRequests:[],operatorControls:{setProjectWorkState:true},projectWorkState:state};
  if(q.action==='getProjectWorkState')data=state;
  if(q.action==='setProjectWorkState'){assert.equal(q.projectKey,projectKey);assert.equal(q.expectedRevision,state.revision);actions.push(q.desired);state={state:q.desired==='stop'?'draining':'open',revision:state.revision+1,blockers:q.desired==='stop'?[{kind:'employee',count:1}]:[]};data=state;}
  if(q.action==='talentCatalog'||q.action==='teamTemplates')data={templates:[]};
  if(q.action==='providerNodeSignals')data={nodes:[],primary:{state:'verified'},checkedAt:Date.now()};
  return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(data));
 }
 const name=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname),file=path.join(base,name);
 if(!/^[\w.-]+$/.test(name)||!fs.existsSync(file))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':'text/html; charset=utf-8'}).end(fs.readFileSync(file,'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{
 await new Promise(r=>fixture.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE});
 try{
  for(const width of [1240,390,320]){
   state={state:'open',revision:0,blockers:[]};actions=[];
   const page=await browser.newPage({viewport:{width,height:850}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
   await page.goto('http://127.0.0.1:'+fixture.address().port+'/autonomous?project='+projectKey+'#overview');
   const control=page.locator('#projectWorkState');await control.waitFor();assert.equal(await control.textContent(),'开工中');
   const bounds=await control.boundingBox();assert(bounds.x>=0&&bounds.x+bounds.width<=width+1,JSON.stringify({width,bounds}));
   await control.click();await page.getByRole('button',{name:'确认',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#projectWorkState')?.dataset.state==='draining');
   assert.match(await control.getAttribute('title'),/员工任务 1/);
   state={state:'stopped',revision:2,blockers:[]};await page.waitForFunction(()=>document.querySelector('#projectWorkState')?.dataset.state==='stopped',null,{timeout:12000});
   await control.click();await page.getByRole('button',{name:'确认',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#projectWorkState')?.dataset.state==='open');
   assert.deepEqual(actions,['stop','open']);assert.deepEqual(errors,[]);
   console.log('PASS project state responsive flow',width);await page.close();
  }
 }finally{await browser.close();fixture.close();}
})().catch(e=>{console.error(e);fixture.close();process.exitCode=1;});
