const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const stored=[],posts=[];
const members=[{id:'dev',role:'developer',state:'idle',name:'Dev A',generation:1,chatBinding:{state:'bound'}}];
const project={projectKey:'fixture',label:'Drive QA',members};
const publicRef='https://drive.google.com/file/d/fixture_drive_ref123/view';
const base=path.join(__dirname,'../console/web');
const fixture=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/owner-dm-attachments'){posts.push('unexpected_native_upload');return res.writeHead(404).end();}
 if(u.pathname==='/api/team/operator'){
  let s='';for await(const c of req)s+=c;const q=JSON.parse(s);let data={};
  if(q.action==='dashboard')data={projects:[project]};
  if(q.action==='talentCatalog'||q.action==='teamTemplates')data={templates:[]};
  if(q.action==='board')data={members,tasks:[],scheduler:{automatic:false},operatorControls:{},productRequests:[],ownerWorkChatReady:{dev:true},ownerDmAttachmentReady:{}};
  if(q.action==='sendOwnerWorkChat'){
   posts.push(q);data={id:q.messageId,body:q.body,state:'complete',createdAt:Date.now()};stored.push(data);
  }
  if(q.action==='readEmployeeBindingHealth')data={projectKey:'fixture',checkedAt:Date.now(),members:[{memberId:'dev',generation:1,state:'verified'}]};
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
 const browser=await chromium.launch(binary?{executablePath:await binary.executablePath(),args:binary.args}:process.env.QA_CHROME_EXECUTABLE?{executablePath:process.env.QA_CHROME_EXECUTABLE}:{});
 try{
  for(const width of [1180,390]){
   const page=await browser.newPage({viewport:{width,height:820},isMobile:width<700,hasTouch:width<700});page.setDefaultTimeout(7000);
   await page.route(/^https:\/\/drive\.google\.com/,route=>route.fulfill({status:200,contentType:'text/html',body:'QA placeholder'}));
   await page.goto('http://127.0.0.1:'+fixture.address().port+'/autonomous?project=fixture#work-chat');
   await page.locator('#workChatPeople [data-member-id=dev]').click();
   const count=posts.length;
   await page.getByRole('button',{name:'添加 Google Drive 附件'}).click();
   const dialog=page.getByRole('dialog',{name:'添加 Google Drive 附件'});
   await dialog.waitFor();
   assert.equal(await page.locator('#workChatAttachOptions').isVisible(),false);
   assert.equal(await dialog.getByRole('link',{name:'打开 Google Drive'}).getAttribute('href'),'https://drive.google.com/drive/my-drive');
   await page.locator('#workChatFileLink').fill('https://drive.google.com.example/file/d/fakefixture123/view');
   await dialog.getByRole('button',{name:'加入草稿'}).click();
   assert.match(await page.locator('#workChatFileIssue').textContent(),/Google Drive/);
   await page.locator('#workChatFileLink').fill(publicRef+'?usp=sharing');
   await dialog.getByRole('button',{name:'加入草稿'}).click();
   await page.getByRole('button',{name:'预览 Drive 文件'}).waitFor();
   assert.equal(posts.length,count);
   await page.locator('#workChatDraft').fill('检查 QA 图片');
   if(width<700)await page.locator('#workChatSend').tap();else await page.locator('#workChatSend').click();
   await page.locator('.work-chat-file').first().waitFor();
   assert.equal(posts.length,count+1);
   assert.deepEqual(Object.keys(posts.at(-1)).sort(),['action','body','expectedGeneration','memberId','messageId','projectKey']);
   assert.equal(posts.at(-1).body,'检查 QA 图片\n'+publicRef);
   const card=page.locator('.work-chat-file').first();
   assert.match(await card.textContent(),/未核验访问/);
   assert.equal(await card.getByRole('link',{name:'在 Drive 打开'}).getAttribute('href'),publicRef);
   if(width<700)await card.getByRole('button',{name:'预览',exact:true}).tap();else await card.getByRole('button',{name:'预览',exact:true}).click();
   await page.locator('.work-chat-media-dialog iframe').waitFor();
   assert.equal(await page.locator('.work-chat-media-dialog iframe').getAttribute('src'),publicRef.replace('/view','/preview'));
   await page.close();stored.length=0;
  }
  console.log('PASS: Drive-first attachment on desktop and phone, verified link only, normal send, private preview and no native upload');
 }finally{await browser.close();fixture.close();}
})().catch(e=>{console.error(e);process.exitCode=1;fixture.close();});
