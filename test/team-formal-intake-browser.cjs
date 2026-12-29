const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web'),projectKey='game-fixture';
let records=new Map(),calls=[],dropFirst=true,all=[],proposalCalls=[],proposalEnabled=false,proposalState='blocked';
const operationId='aabbccdd-1234-4abc-8def-aabbccddeeff';
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let body='';for await(const c of req)body+=c;const q=JSON.parse(body);all.push(q.action);let data={};
  if(q.action==='dashboard')data={projects:[{projectKey,label:'Game fixture',members:[],scheduler:{automatic:false}}]};
  if(q.action==='talentCatalog'||q.action==='teamTemplates')data={templates:[],talent:[],catalog:[]};
  if(q.action==='board')data={members:[],tasks:[],roleProfiles:[],scheduler:{automatic:false},operatorControls:{},ownerLeadProposalEnabled:proposalEnabled,ownerLeadPending:proposalEnabled?[...records.values()].filter(r=>r.state==='submitted').map(r=>({id:r.id,revision:r.revision,state:proposalState,...(proposalState==='running'?{operationId}:{})})):[],leaderDeliveryEnabled:false,productRequests:[...records.values()],taskPlanReviews:[],onboarding:[]};
  if(q.action==='submitProductRequest'){
   assert.equal(q.projectKey,projectKey);assert.match(q.requestId,/^[a-f0-9-]{36}$/);calls.push(q);
   const existing=records.get(q.requestId);if(existing)assert.equal(existing.body,q.body);
   else records.set(q.requestId,{id:q.requestId,body:q.body,revision:1,state:'submitted',created_at:Date.now()});
   if(dropFirst){dropFirst=false;res.writeHead(503,{'content-type':'application/json'});return res.end(JSON.stringify({error:'synthetic lost acknowledgement'}));}
   data=records.get(q.requestId);
  }
  if(q.action==='sendOwnerLeadProposal'||q.action==='reconcileOwnerLeadProposal'){assert.equal(q.projectKey,projectKey);const r=records.get(q.id);assert.equal(r.revision,q.expectedRevision);proposalCalls.push(q);if(q.action==='sendOwnerLeadProposal'){assert.equal(proposalState,'ready');proposalState='running';data={state:'running',operationId};}else{assert.equal(q.operationId,operationId);r.state='proposed';r.revision=2;r.proposal='## Fixture scoped proposal\n\n- **First step**\n- Verify\n\n| Item | Result |\n| --- | --- |\n| Scope | Ready |\n\n<script>alert(1)</script>';r.proposal_source='observed_owner_review';data={state:'settled',operationId};}}
  res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify(data));
 }
 const file=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname);if(!fs.existsSync(path.join(base,file)))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8'});
 res.end(fs.readFileSync(path.join(base,file),'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE});try{
 for(const viewport of [{width:1200,height:900},{width:390,height:844}]){
  records=new Map();calls=[];all=[];dropFirst=true;proposalEnabled=false;proposalState='blocked';proposalCalls=[];
  const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/autonomous?project='+projectKey+'#tasks');
  await page.getByRole('button',{name:'需求与计划',exact:true}).click();
  await page.getByText('登记正式产品需求',{exact:true}).click();await page.getByLabel('需求内容',{exact:true}).fill('Original fixture requirement');
  await page.getByRole('button',{name:'保存正式需求',exact:true}).click();
  await page.locator('#taskFormalSaveStatus').getByText(/保存结果待核对/).waitFor();
  assert.equal(await page.getByLabel('需求内容',{exact:true}).inputValue(),'Original fixture requirement');
  await page.getByRole('button',{name:'保存正式需求',exact:true}).click();
  await page.locator('#taskRegisteredRequests').getByText('Original fixture requirement',{exact:true}).first().waitFor();
  assert.equal(calls.length,2);assert.equal(calls[0].requestId,calls[1].requestId);assert.equal(records.size,1);
  assert.equal([...records.values()][0].state,'submitted');assert(!all.some(a=>['sendOwnerLeadProposal','decideProductRequest','releaseFinalizedTaskPlan','start'].includes(a)));
  assert.equal(await page.locator('#taskPlanningPanel').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
  // Same task-planning page exposes only permitted native proposal action.
  proposalEnabled=true;await page.reload();await page.getByRole('button',{name:'需求与计划',exact:true}).click();
  const registered=page.locator('#taskRegisteredRequests');await registered.getByText(/尚有未结案/).waitFor();
  assert.equal(await registered.getByRole('button',{name:'送给 Lead',exact:true}).count(),0);
  proposalState='ready';await page.reload();await page.getByRole('button',{name:'需求与计划',exact:true}).click();
  await registered.getByRole('button',{name:'送给 Lead',exact:true}).click();
  await registered.getByRole('button',{name:'核对 Lead 回执',exact:true}).click();
  await registered.getByRole('heading',{name:'Fixture scoped proposal',exact:true}).waitFor();
  await registered.getByRole('columnheader',{name:'Item',exact:true}).waitFor();
  await registered.getByText('人工核对的原网页回复 · 历史模型未证实 · 不作自动执行凭据',{exact:true}).waitFor();
  assert.equal(await registered.locator('script').count(),0);
  assert.equal(await registered.locator('.formal-record-markdown').evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)),true);
  assert.equal(proposalCalls.length,2);assert.equal(proposalCalls[0].id,proposalCalls[1].id);assert.equal(proposalCalls[1].operationId,operationId);
  assert(!all.some(a=>['decideProductRequest','releaseFinalizedTaskPlan','start'].includes(a)));
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('PASS: formal requirement intake and proposal desktop/mobile, paused/no execution, exact idempotent retry and blocked/native receipt flow');
 }finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1});
