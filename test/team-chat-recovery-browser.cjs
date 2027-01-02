const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const stored=[],posts=[];
const receipt={projectKey:'fixture',memberId:'dev',generation:1,lastConfirmedAt:1234567890,currentTask:null,findings:[{code:'message_not_submitted',source:'owner_work_chat',reference:'original-receipt',at:1234567899}],digest:'a'.repeat(64),blockers:[]};
let reviewedAt=null,handOffReads=0,switchChecks=0,staged=false,initialized=false;
const candidateUrl="https://chatgpt.com/g/g-p-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/c/00000000-0000-4000-8000-000000000003";
const signoffId="00000000-0000-4000-8000-000000000019";
const members=[{id:'dev',role:'lead',state:'idle',name:'Dev A',generation:1}];
const project={projectKey:'fixture',label:'Drive QA',members};
const publicRef='https://drive.google.com/file/d/fixture_drive_ref123/view';
const galleryRef='https://drive.google.com/file/d/fixture_drive_img456/view';
const galleryRef2='https://drive.google.com/file/d/fixture_drive_img789/view?resourcekey=fixture';
const base=path.join(__dirname,'../console/web');
const fixture=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/owner-dm-attachments'){posts.push('unexpected_native_upload');return res.writeHead(404).end();}
 if(u.pathname==='/api/team/operator'){
  let s='';for await(const c of req)s+=c;const q=JSON.parse(s);let data={};
  if(q.action==='dashboard')data={projects:[project]};
  if(q.action==='talentCatalog'||q.action==='teamTemplates')data={templates:[]};
  if(q.action==='board')data={members,tasks:[],scheduler:{automatic:false},operatorControls:{},productRequests:[],ownerWorkChatReady:{dev:true},ownerDmAttachmentReady:{},chatRecoveryCards:staged?[]:[{...receipt,reviewedAt}],signedChatSwitches:staged?[{memberId:'dev',state:initialized?'ready':'awaiting_initialization',targetChatId:'00000000-0000-4000-8000-000000000003',expectedGeneration:2,targetGeneration:3}]:[]};
  if(q.action==='confirmChatRecoveryReview'){
   posts.push(q);reviewedAt=Date.now();
   data={...receipt,state:'reviewed',reviewedAt,bindingChanged:false,dispatched:false};
  }
  if(q.action==='readChatHandoffPackage'){
   assert.equal(q.expectedDigest,receipt.digest);assert.equal(q.memberId,'dev');assert.equal(q.expectedGeneration,1);handOffReads++;
   data={...receipt,incidentDigest:receipt.digest,digest:'c'.repeat(64),reviewedAt,task:null,code:{state:'not_applicable'},
    status:reviewedAt?'reviewed_copy_ready':'internal_draft',bindingChanged:false,dispatched:false};
  }
  if(['prepareChatHandoffSignoff','verifyChatHandoffSignoff'].includes(q.action)){
   assert.equal(q.targetUrl,candidateUrl);assert.equal(q.expectedDigest,receipt.digest);assert.equal(q.packageDigest,'c'.repeat(64));
   const verifying=q.action==='verifyChatHandoffSignoff';
   if(verifying)assert.equal(q.signoffId,signoffId);
   posts.push(q);
   data={id:signoffId,projectKey:'fixture',memberId:'dev',generation:1,targetGeneration:3,packageDigest:'c'.repeat(64),
    state:verifying?'receipt_verified':'awaiting_chat_receipt',text:'合成签收文字',bindingChanged:false,dispatched:false};
  }
  if(q.action==='inspectChatHandoffSwitch'){
   assert.equal(q.signoffId,signoffId);assert.equal(q.targetUrl,candidateUrl);posts.push(q);
   const blocked=switchChecks++===0;
   data={state:blocked?'blocked':'ready_for_operator_review',projectKey:'fixture',memberId:'dev',generation:1,targetGeneration:3,packageDigest:'c'.repeat(64),
    checks:blocked?{oldAccess:'verifier_missing',policy:'disabled'}:{oldAccess:'revoked',policy:'enabled'},blockers:blocked?['oldAccess','policy']:[],
    bindingChanged:false,taskTransferred:false,dispatched:false};
  }
  if(q.action==='stageSignedChatHandoff'){
   assert.equal(q.signoffId,signoffId);assert.equal(q.targetUrl,candidateUrl);assert.equal(q.confirm,true);posts.push(q);staged=true;
   data={state:'awaiting_initialization',projectKey:'fixture',memberId:'dev',sourceGeneration:1,targetGeneration:3,signoffId,
    oldChatDetached:true,taskTransferred:false,dispatched:false};
  }
  if(q.action==='initializeEmployeeChat'){
   assert.ok(staged);assert.equal(q.expectedGeneration,2);assert.equal(q.chatId,'00000000-0000-4000-8000-000000000003');
   posts.push(q);initialized=true;data={state:'complete'};
  }
  if(q.action==='listOwnerWorkChat')data={memberId:q.memberId,generation:q.expectedGeneration,messages:stored};
  res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify(data));
 }
 const name=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname);
 if(!fs.existsSync(path.join(base,name)))return res.writeHead(404).end();
 const type=name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html; charset=utf-8';
 res.writeHead(200,{'content-type':type});res.end(fs.readFileSync(path.join(base,name),'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{
 await new Promise(r=>fixture.listen(0,'127.0.0.1',r));
 const binary=process.env.ICON_QA_CHROMIUM_MODULE?(await import(process.env.ICON_QA_CHROMIUM_MODULE)).default:null;
 const browser=await chromium.launch(binary?{executablePath:await binary.executablePath(),args:binary.args}:{});
 try{
  const page=await browser.newPage({viewport:{width:1180,height:820}});page.setDefaultTimeout(7000);
  const base='http://127.0.0.1:'+fixture.address().port+'/autonomous?project=fixture';
  await page.goto(base+'#overview');
  const overview=page.locator('#overviewChatRecovery');
  assert.equal(await overview.getByRole('button',{name:'查看交接'}).isVisible(),false);
  await overview.locator('summary').click();
  await overview.getByRole('button',{name:'查看交接'}).click();
  const dlg=page.getByRole('dialog',{name:'交接核对'});
  await dlg.getByText('未提交到员工 Chat',{exact:false}).waitFor();
  await dlg.getByRole('button',{name:'生成交接单'}).click();
  await dlg.getByText('工作交接单 · 内部草稿',{exact:false}).waitFor();
  assert.equal(await dlg.getByRole('button',{name:'复制交接单'}).count(),0);
  await dlg.getByRole('button',{name:'确认已人工核对'}).click();
  await dlg.getByText('已记录核对。未换绑、未重发、未派工。').waitFor();
  assert.deepEqual(posts,[{projectKey:'fixture',action:'confirmChatRecoveryReview',memberId:'dev',expectedGeneration:1,expectedDigest:receipt.digest}]);
  await dlg.getByRole('button',{name:'关闭'}).click();
  await overview.getByRole('button',{name:'查看核对记录'}).waitFor();
  await page.goto(base+'#work-chat');
  await page.locator('#workChatPeople [data-member-id=dev]').click();
  await page.locator('#workChatRecovery summary').click();
  await page.locator('#workChatRecovery').getByRole('button',{name:'查看核对记录'}).click();
  await dlg.getByRole('button',{name:'生成交接单'}).click();
  await dlg.getByRole('button',{name:'复制交接单'}).waitFor();
  assert.equal(handOffReads,2);

  assert.equal(posts.length,1);
  await page.close();
  console.log('PASS: overview and Lead chat show recovery card; exact review with no message or dispatch');
 }finally{await browser.close();fixture.close();}
})().catch(e=>{console.error(e);process.exitCode=1;fixture.close();});
