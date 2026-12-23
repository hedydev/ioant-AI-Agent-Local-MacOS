const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web'), projectKey='office-fixture';
const members=[{id:'a',name:'Dev A',role:'developer',state:'working',generation:1,task_id:'build'},{id:'b',name:'Lead',role:'lead',state:'idle',generation:1}];
const lanes=[{member:'b',generation:1,kind:'message',state:'running',work_key:'msg:m',project:projectKey}];
const msg=[{id:'m',sender:'a',recipient:'b',project:projectKey,ack_at:null}];
let conversing=false,unexpected=[];
const fixture=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let input='';for await(const c of req)input+=c;const q=JSON.parse(input);let data={};
  if(q.action==='dashboard')data={projects:[{projectKey,label:'办公动画测试',members}]};
  else if(q.action==='board')data={members,tasks:[{id:'build',memberId:'a',state:'running',title:'编辑器'}],scheduler:{automatic:false},operatorControls:{},productRequests:[],responseLanes:conversing?lanes:[],recentMessages:conversing?msg:[],messageDeliveryEnabled:true};
  else if(q.action==='talentCatalog'||q.action==='teamTemplates')data={templates:[]};
  else if(!/^(read|list|projectSetupOptions|providerConnectionStatus|providerNodeSignals|openclawExecutionStatus)/.test(q.action)){unexpected.push(q.action);return res.writeHead(403).end();}
  return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(data));
 }
 const name=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname),file=path.join(base,name);
 if(!/^[\w.-]+$/.test(name)||!fs.existsSync(file))return res.writeHead(404).end();
 const type=name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html; charset=utf-8';
 res.writeHead(200,{'content-type':type});res.end(fs.readFileSync(file,'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});
(async()=>{
 await new Promise(r=>fixture.listen(0,'127.0.0.1',r));
 const binary=process.env.ICON_QA_CHROMIUM_MODULE?(await import(process.env.ICON_QA_CHROMIUM_MODULE)).default:null;
 const browser=await chromium.launch(binary?{executablePath:await binary.executablePath(),args:binary.args}:process.env.QA_CHROME_EXECUTABLE?{executablePath:process.env.QA_CHROME_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:{} );
 try{
  for(const reduced of [false,true]){
   conversing=false;
   const page=await browser.newPage({viewport:{width:reduced?375:1240,height:820},reducedMotion:reduced?'reduce':'no-preference'});
   page.setDefaultTimeout(10000);await page.route('**/team-office-three-runtime.js',route=>route.abort());
   await page.clock.install();
   await page.goto('http://127.0.0.1:'+fixture.address().port+'/autonomous?project='+projectKey+'#office');
   await page.waitForFunction(()=>document.querySelector('.office-stage')?.dataset.officeRenderer==='two');
   const canvas=page.locator('#projectOfficeMode canvas[aria-label^="2D 项目办公室"]'),summary=page.locator('[data-office-summary]');
   const sample=()=>canvas.evaluate(el=>el.toDataURL());
   await page.waitForFunction(()=>document.querySelector('[data-office-summary]')?.textContent.includes('0 组'));
   const desk=await sample();await page.clock.runFor(175);
   assert.equal((await sample())===desk,reduced,'typing animation is visible only without reduced motion');
   conversing=true;
   await page.clock.fastForward(12000);
   await page.waitForFunction(()=>document.querySelector('[data-office-summary]')?.textContent.includes('1 组'));
   await page.clock.runFor(60);
   const arrivedAtStart=await canvas.evaluate(async el=>{
    const {officeDestinations,officeLayout}=await import('/team-office-scene.js');
    const a={id:'a',role:'developer',inConversation:true},b={id:'b',role:'lead',inConversation:true};
    const targets=officeDestinations(officeLayout(el.clientWidth,2,1,{minHeight:el.parentElement.clientHeight,extra:100}),[a,b],[{from:a,to:b}]);
    const ratio=el.width/el.clientWidth;const x=Math.round(targets[0].x*ratio),y=Math.round((targets[0].y-2)*ratio);
    const rgb=el.getContext('2d').getImageData(x,y,1,1).data;
    return rgb[0]===168&&rgb[1]===194&&rgb[2]===237;
   });
   assert.equal(arrivedAtStart,reduced,'normal mode walks toward the meeting; reduced motion snaps there');
   await page.clock.runFor(1800);const meeting=await sample();await page.clock.runFor(175);
   assert.equal((await sample())===meeting,reduced,'speaking gesture and speech dots follow motion preference');
   await page.locator('#officeDirectoryButton').click();
   await page.getByRole('button',{name:/Dev A · 沟通中/}).waitFor();
   assert.match(await summary.textContent(),/1 组内部沟通/);
   await page.close();
  }
  assert.deepEqual(unexpected,[]);
  console.log('PASS: real Console Canvas displays working, walking and talking on desktop; mobile reduced-motion is static and accessible');
 }finally{await browser.close();fixture.close();}
})().catch(e=>{console.error(e);process.exitCode=1;fixture.close();});
