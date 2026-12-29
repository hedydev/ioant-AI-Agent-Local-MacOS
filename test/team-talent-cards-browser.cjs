const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const base=path.join(__dirname,'../console/web'),projectKey='talent-fixture';
const roster=[];
const fixture=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname==='/api/team/operator'){
  let input='';for await(const c of req)input+=c;const q=JSON.parse(input);let data={};
  if(q.action==='dashboard')data={projects:[{projectKey,label:'测试项目',members:roster}]};
  if(q.action==='board')data={members:roster,tasks:[],productRequests:[],operatorControls:{}};
  if(q.action==='talentCatalog')data={templates:[
{role:'lead',label:'技术负责人',english:'Technical Lead',builtin:true,icon:'roles',responsibilities:'把需求拆成可验收的任务，协调分工、依赖与风险。'},
{role:'developer',label:'开发工程师',english:'Developer',builtin:true,icon:'roles',responsibilities:'在约定的代码范围内实现功能。'},
{role:'qa',label:'测试工程师',english:'QA Engineer',builtin:true,icon:'roles',responsibilities:'测试功能与界面。'},
{role:'devops',label:'运维工程师',english:'DevOps Engineer',builtin:true,icon:'roles',responsibilities:'核对运行状态。'},
{role:'designer',label:'UI/UX 设计师',english:'UI/UX Designer',builtin:true,icon:'roles',responsibilities:'设计界面与体验。'},
{role:'audio_designer',label:'音频设计师',english:'Audio Designer',builtin:true,icon:'roles',responsibilities:'设计原创游戏声音。'},
{role:'writer',label:'文档专员',english:'Technical Writer',builtin:true,icon:'roles',responsibilities:'核对文档。'},
{role:'reviewer',label:'代码审核员',english:'Code Reviewer',builtin:true,icon:'roles',responsibilities:'独立审核代码。'},
{role:'product',label:'产品',english:'Product Designer',builtin:true,icon:'roles',recruitment:'consultation_only',readinessNote:'旧的说明',responsibilities:'执行型岗位：产出玩法规则、数值与关卡设计、配置和试玩结论。'},
{role:'technical_artist',label:'3D 技术美术',english:'3D Technical Artist',builtin:false,icon:'roles',responsibilities:'负责原创游戏3D美术方向、环境和角色资产规格。'.repeat(12)}]};
  if(q.action==='teamTemplates')data={templates:[]};
  if(q.action==='providerNodeSignals')data={nodes:[],primary:{state:'verified'},checkedAt:Date.now()};
  return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(data));
 }
 const name=u.pathname==='/autonomous'?'team-autonomous.html':path.basename(u.pathname),file=path.join(base,name);
 if(!/^[\w.-]+$/.test(name)||!fs.existsSync(file))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':'text/html; charset=utf-8'}).end(fs.readFileSync(file,'utf8').replace('{{CONSOLE_TOKEN}}','a'.repeat(64)));
});

(async()=>{
 await new Promise(r=>fixture.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.QA_CHROME_EXECUTABLE});
 try{for(const width of [1405,1240,390,320])for(const colorScheme of ['light','dark']){
 const page=await browser.newPage({viewport:{width,height:850},colorScheme}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
 await page.goto('http://127.0.0.1:'+fixture.address().port+'/autonomous?project='+projectKey+'#talent');
 const cards=page.locator('#talentCards .personnel-card');await cards.nth(9).waitFor();
 const results=await cards.evaluateAll(cards=>cards.map(c=>{
 const h=c.querySelector('.personnel-card-heading'),name=c.querySelector('.personnel-card-identity'),english=name.querySelector('small'),badge=c.querySelector('.personnel-card-status'),desc=c.querySelector('.personnel-card-body p');
 const line=parseFloat(getComputedStyle(english).lineHeight)||parseFloat(getComputedStyle(english).fontSize)*1.4;
 return {title:name.querySelector('strong').textContent,identity:name.getBoundingClientRect().width,englishLines:english.getBoundingClientRect().height/line,overlap:badge.getBoundingClientRect().top<name.getBoundingClientRect().bottom-1,overflow:c.scrollWidth>c.clientWidth+1,clamp:getComputedStyle(desc).webkitLineClamp};}));
 for(const r of results){assert(r.identity>=80,JSON.stringify(r));assert(r.englishLines<=2.2,JSON.stringify(r));assert(!r.overlap&&!r.overflow,JSON.stringify(r));assert.equal(r.clamp,'3');}
 const product=cards.filter({hasText:'Product Designer'});await product.getByText('按项目启用',{exact:true}).waitFor();await product.getByRole('button',{name:'职业详情'}).click();await page.getByText('全局模板仅供咨询；经授权的项目可在招聘面板启用并核验七项固定版本产品技能，之后仅该项目可招聘。其他项目仍不可招聘。',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);console.log('PASS talent card',width,colorScheme);await page.close();
 }}finally{await browser.close();fixture.close();}
})().catch(e=>{console.error(e);fixture.close();process.exitCode=1;});
