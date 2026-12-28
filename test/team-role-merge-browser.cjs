const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web'),projectKey='merge-fixture';
const roster=[{id:'lead',name:'Lead',role:'lead',state:'idle',generation:1},{id:'keep',name:'产品 A',role:'product',state:'idle',generation:1},{id:'src1',name:'产品 B',role:'product',state:'idle',generation:1},{id:'src2',name:'产品 C',role:'product',state:'idle',generation:1},{id:'qa',name:'QA',role:'qa',state:'idle',generation:1}];
let plan=null,calls=[];
const fixture=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let input='';for await(const c of req)input+=c;const q=JSON.parse(input);let data={};calls.push(q);
  if(q.action==='dashboard')data={projects:[{projectKey,label:'测试项目',members:roster}]};
  if(q.action==='board')data={members:roster,tasks:[],productRequests:[],operatorControls:{},roleMergeAvailable:true};
  if(q.action==='roleMergeStatus')data=plan;
  if(q.action==='roleMergePreview'){assert.equal(q.keepId,'keep');assert.deepEqual(q.sourceIds,['src1','src2']);data={commit:'a'.repeat(40),tasks:[],documents:['docs/handoff.md'],previewDigest:'d'.repeat(64)};}
  if(q.action==='prepareRoleMerge'){assert.deepEqual(q.documents,['docs/handoff.md']);assert.equal(q.confirm,true);plan={id:'fixture-id',packageDigest:'f'.repeat(64),state:'prepared',keep:roster[1],sources:[roster[2],roster[3]],documents:q.documents,tasks:[],receipts:{keep:{state:'not_started',verified:false},lead:{state:'not_started',verified:false}},blockers:[],retirementVerificationAvailable:false,readyToCheckRetirement:false};data=plan;}
  if(q.action==='sendRoleMerge'){assert.equal(q.confirm,true);plan.receipts[q.recipient]={state:'complete',verified:true};data=plan;}
  if(q.action==='cancelRoleMerge'){plan={...plan,state:'cancelled'};data=plan;}
  if(q.action==='talentCatalog'||q.action==='teamTemplates')data={templates:[]};
  if(q.action==='providerNodeSignals')data={nodes:[],primary:{state:'verified'},checkedAt:Date.now()};
  return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(data));
 }
 const name=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname),file=path.join(base,name);
 if(!/^[\w.-]+$/.test(name)||!fs.existsSync(file))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':'text/html; charset=utf-8'}).end(fs.readFileSync(file,'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{
 await new Promise(r=>fixture.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE});
 try{for(const width of [1240,390,320]){
  plan=null;calls=[];const page=await browser.newPage({viewport:{width,height:850}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
  await page.goto('http://127.0.0.1:'+fixture.address().port+'/autonomous?project='+projectKey+'#people');
  await page.getByRole('button',{name:'岗位合并',exact:true}).click();
  const dialog=page.locator('#roleMergeDialog');await dialog.waitFor();
  const box=await dialog.boundingBox();assert(box.x>=0&&box.x+box.width<=width+1,JSON.stringify(box));
  await dialog.getByLabel('保留员工').selectOption('keep');await dialog.getByLabel('产品 B').check();await dialog.getByLabel('产品 C').check();
  assert.equal(await dialog.getByLabel('QA').count(),0);
  await dialog.getByRole('button',{name:'预览交接范围'}).click();
  await dialog.getByLabel('交接摘要').fill('文档已整理');await dialog.getByLabel('选择已提交的交接文档（最多四份）').selectOption('docs/handoff.md');
  await dialog.getByRole('button',{name:'准备交接'}).click();await page.getByRole('button',{name:'确认',exact:true}).click();
  await dialog.getByText('交接编号 fixture-id').waitFor();
  let sends=dialog.getByRole('button',{name:'发送签收请求',exact:true});assert.equal(await sends.nth(1).isEnabled(),false);
  await sends.nth(0).click();await page.getByRole('button',{name:'确认',exact:true}).click();await dialog.getByText('保留员工签收 · 已核实').waitFor();
  await sends.nth(1).click();await page.getByRole('button',{name:'确认',exact:true}).click();await dialog.getByText('Leader 已重新分工确认 · 已核实').waitFor();
  assert.equal(await dialog.getByRole('button',{name:'完成合并并退出原员工'}).isEnabled(),false);assert.equal(calls.some(x=>x.action==='finishRoleMerge'),false);
  await dialog.getByRole('button',{name:'取消合并'}).click();await page.getByRole('button',{name:'确认',exact:true}).click();await dialog.getByRole('button',{name:'预览交接范围'}).waitFor();
  assert.deepEqual(errors,[]);console.log('PASS role merge UI',width);await page.close();
 }}finally{await browser.close();fixture.close();}
})().catch(e=>{console.error(e);fixture.close();process.exitCode=1;});
