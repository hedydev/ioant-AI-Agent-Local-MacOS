const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web'),projectKey='office-fixture';let health='success';
const members=[{id:'a',name:'Dev A',role:'developer',state:'idle',generation:1}];
const calls=[];
const fixture=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let input='';for await(const c of req)input+=c;const q=JSON.parse(input);calls.push(q.action);let data={};
  if(q.action==='dashboard')data={projects:[{projectKey,label:'办公室项目',members}]};
  if(q.action==='board')data={members,tasks:[],scheduler:{automatic:false},operatorControls:{},productRequests:[]};
  if(q.action==='talentCatalog'||q.action==='teamTemplates')data={templates:[]};
  if(q.action==='providerNodeSignals')data={checkedAt:Date.now(),nodes:[
   {id:'m1',label:'m1 pro',state:'verified'},{id:'i7',label:'mac i7',state:'verified'}],
   primary:health==='danger'?{state:'unreachable',reason:'authorization_failed'}:health==='neutral'?{state:'unknown'}:{state:'verified'}};
  return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(data));
 }
 const name=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname),file=path.join(base,name);
 if(!/^[\w.-]+$/.test(name)||!fs.existsSync(file))return res.writeHead(404).end();
 const type=name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':'text/html; charset=utf-8';
 res.writeHead(200,{'content-type':type}).end(fs.readFileSync(file,'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{
 await new Promise(r=>fixture.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const [width,reduced,renderer] of [[1240,false,'three'],[390,true,'two']]){
   health='success';
   const page=await browser.newPage({viewport:{width,height:850},reducedMotion:reduced?'reduce':'no-preference'});
   if(renderer==='two')await page.route('**/team-office-three-runtime.js',route=>route.abort());
   page.setDefaultTimeout(8000);await page.clock.install();
   await page.goto('http://127.0.0.1:'+fixture.address().port+'/autonomous?project='+projectKey+'#office');
   const office=page.locator('#projectOfficeMode'),header=page.locator('.workspace>header');
   const dialog=page.locator('#serviceHealthDialog');await office.waitFor();
   await page.waitForFunction(r=>document.querySelector('.office-stage')?.dataset.officeRenderer===r,renderer);
   assert.equal(await page.locator('#serviceHealthStrip').isVisible(),false);
   assert.equal(await page.locator('#project').isVisible(),true);
   const select=await page.locator('#project').boundingBox(),theme=await page.locator('#theme').boundingBox();
   assert.ok(Math.abs((select.y+select.height/2)-(theme.y+theme.height/2))<=10);
   const bar=await header.boundingBox();assert.ok(bar.x>=0&&bar.x+bar.width<=width+1);
   const clickBlackboard=async()=>{
    if(renderer==='two'){const c=office.locator('canvas:not([hidden])'),b=await c.boundingBox();await page.mouse.click(b.x+b.width-70,b.y+107);}
    else{
     const c=office.locator('.office-three-canvas');await page.waitForFunction(()=>document.querySelector('.office-three-canvas')?.dataset.officeHealthPoint);
     const b=await c.boundingBox(),[x,y]=(await c.getAttribute('data-office-health-point')).split(',').map(Number);
     await page.mouse.click(b.x+b.width*x,b.y+b.height*y);
    }
   };
   await clickBlackboard();await dialog.waitFor();
   await dialog.getByText('默认连接',{exact:true}).waitFor();
   await dialog.getByText('mac i7',{exact:true}).waitFor();
   assert.equal(new URL(page.url()).hash,'#office');
   const outside=await dialog.boundingBox();assert.ok(outside.x>2&&outside.y>2);
   await page.mouse.click(2,2);await dialog.waitFor({state:'hidden'});
   const anchored=page.locator('#officeHealthKeyboard');await anchored.focus();await page.keyboard.press('Enter');await dialog.waitFor();
   await dialog.getByRole('button',{name:'关闭弹窗'}).click();
   if(process.env.QA_OFFICE_SCREENSHOTS)await page.screenshot({path:process.env.QA_OFFICE_SCREENSHOTS+'/office-'+width+'.png'});
   health='danger';await page.clock.fastForward(31000);
   await clickBlackboard();await dialog.getByText('授权失败',{exact:true}).waitFor();
   if(process.env.QA_OFFICE_SCREENSHOTS)await page.screenshot({path:process.env.QA_OFFICE_SCREENSHOTS+'/office-alarm-'+width+'.png'});
   health='neutral';await page.clock.fastForward(61000);
   await dialog.getByText('未检查',{exact:true}).waitFor();
   await dialog.getByRole('button',{name:'关闭弹窗'}).click();
   await page.evaluate(()=>location.hash='overview');
   await page.locator('#serviceHealthStrip').waitFor();
   console.log('Verified viewport '+width+' '+renderer);
   await page.close();
  }
  assert.ok(calls.every(s=>['dashboard','board','providerNodeSignals','listBehavior','talentCatalog','teamTemplates','ceoRunnerStatus','ceoWorkbenchList'].includes(s)),JSON.stringify([...new Set(calls)]));
  console.log('PASS: real 3D and fallback blackboard clicks, shared health updates, reduced motion, mobile header, regular page strip');
 }finally{await browser.close();fixture.close();}
})().catch(e=>{console.error(e);process.exitCode=1;fixture.close();});
