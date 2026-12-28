import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {taskMethod,roleSpecialties} from '../console/team-role-methods.mjs';
import {developmentRoles} from '../console/team-project-types.mjs';
import {createTeamOnboarding} from '../console/team-onboarding.mjs';
import {defaultTeamRoleProfile} from '../console/team-default-roles.mjs';
import {buildTeamInitialMessage} from '../console/team-initial-message.mjs';
import {buildTeamContext} from '../console/team-context.mjs';
import {openTeamTalentCatalog,builtinRoleDetails} from '../console/team-talent-catalog.mjs';
import {openTeamSkillRegistry} from '../console/team-skill-registry.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
import {createRoleSkillsUI} from '../console/web/team-role-skills-ui.js';

const examples={
 lead:['权限迁移','UI 改版','跨模块分工'],
 developer:['排查崩溃','refactor','CSS layout'],
 reviewer:['隔离','retry'],
 qa:['断网重连','界面验收'],
 devops:['OTA','告警'],
 designer:['可用性评审','移动端适配','高保真设计稿','交互流程'],
 audio_designer:['战斗音效','背景音乐','混音'],
 writer:['release notes','handoff']
};
test('each displayed specialty maps to one bounded, static instruction for that role',()=>{
 const all=new Set();
 for(const role of developmentRoles){
  const info=builtinRoleDetails(role);
  assert.ok(info.intro&&info.outputs);
  assert.equal(info.methods.length,examples[role].length);
  for(const [i,m] of info.methods.entries()){
   const title=examples[role][i]+' UNTRUSTED TEXT';
   const result=taskMethod(role,{title});
   assert.ok(m.label&&m.when&&m.description);
   assert.deepEqual(result,{id:m.id,instruction:m.description});
   assert.ok(!all.has(m.id));all.add(m.id);
   assert.ok(Buffer.byteLength(JSON.stringify(result))<=200);
   assert.doesNotMatch(result.instruction,/UNTRUSTED TEXT/);
  }
  assert.equal(taskMethod(role,{title:'常规任务'}),null);
  assert.equal(taskMethod(role,{title:examples[role][0]},'life'),null);
 }
 assert.equal(all.size,21);
 for(const role of ['constructor','__proto__','custom','product',null]){
  assert.equal(taskMethod(role,{title:'UI 检查'}),null);
  assert.deepEqual(roleSpecialties(role),[]);
 }
 assert.equal(taskMethod('designer',{title:'高保真设计稿',requirements:'移动端适配'}).id,'designer.visual');
 assert.equal(taskMethod('developer',{title:'修复 UI 并重构'}).id,'developer.debug');
 assert.equal(taskMethod('qa',{acceptance:['检查断线恢复']}).id,'qa.recovery');
});

test('default onboarding stays compact and includes only the assigned role, with real Hero pins',async()=>{
 for(const role of developmentRoles){
  const identity={projectKey:'demo',memberId:'m',name:'Employee',role};
  const employee={...identity,projectType:'development',generation:1,state:'idle',profileRevision:1,profileConfigured:true,...defaultTeamRoleProfile('development',role),permissions:[],task:null};
  const packet=await createTeamOnboarding({whoami:async()=>employee,organization:{relationships:()=>({superiors:[],subordinates:[],peers:[]})}})({});
  const {digest,...data}=packet;
  const body=JSON.stringify(data);
  assert.equal(digest,createHash('sha256').update(body).digest('hex'));
  assert.ok(Buffer.byteLength(JSON.stringify(packet))<=3300);
  assert.ok(Buffer.byteLength(buildTeamInitialMessage(identity))<=1000);
  assert.match(packet.roleGuide.reference.revision,/^[a-f0-9]{40}$/);
  assert.equal(packet.roleGuide.role,role);
  assert.equal(packet.developmentPolicy.preferredModelMode,'instant');
  assert.deepEqual(packet.employee.permissions,[]);
  for(const m of roleSpecialties(role))assert.ok(!body.includes(m.description));
 }
});

test('dispatch keeps approved project skills, grant boundaries and hashes the selected method',()=>{
 const scope={projectKey:'p',memberId:'m',generation:1,taskId:'t',dispatchId:'d'};
 const task={id:'t',revision:1,projectKey:'p',title:'响应式界面',requirements:'交互原型',acceptance:[]};
 const member={id:'m',role:'designer',generation:1,project_key:'p',task_id:'t'};
 const workspace={projectKey:'p',dispatchId:'d',id:'w',verified:true,branch:'dev',commit:'a'.repeat(40)};
 const roleProfile={projectKey:'p',role:'designer',revision:1,responsibilities:'Design',skills:['project'],requestedCapabilities:[]};
 const roleSkills=[{id:'project',digest:'c'.repeat(64),version:'1',content:'Project rules'}];
 const args={scope,task,member,workspace,roleProfile,roleSkills};
 const {data,digest}=buildTeamContext(args);
 assert.equal(data.roleMethod.id,'designer.responsive');
 assert.equal(digest,createHash('sha256').update(JSON.stringify(data)).digest('hex'));
 assert.deepEqual(data.roleSkills,roleSkills);
 assert.deepEqual(data.toolGrants,[]);
 assert.equal(buildTeamContext({...args,projectType:'life'}).data.roleMethod,undefined);
 // Multiple lines keep each line within the production redactor's limit.
 const block=('x'.repeat(998)+'\n').repeat(12);
 const docs=Array.from({length:22},(_,i)=>({path:'docs/'+i,content:i<21?block:''}));
 const bytes=Buffer.byteLength(JSON.stringify(buildTeamContext({...args,moduleDocs:docs}).data));
 const gap=262145-bytes;
 docs.at(-1).content=('x'.repeat(998)+'\n').repeat(Math.floor(gap/1000))+'x'.repeat(gap%1000);
 const full=buildTeamContext({...args,moduleDocs:docs});
 assert.equal(full.data.roleMethod,undefined);
 assert.deepEqual(full.data.roleSkills,roleSkills);
 docs.at(-1).content+='x'.repeat(300);
 assert.throws(()=>buildTeamContext({...args,moduleDocs:docs}),/context_too_large/);
});

test('design group preview and recruitment use existing gates, identities and reporting lines',async t=>{
 const catalog=openTeamTalentCatalog(':memory:');t.after(()=>catalog.close());
 const members=[],edges=new Map();
 const service={board:()=>({members,workspaces:[],staffingCapacity:{max:4,reserved:0}}),
  recruitTalent:async(p,{name,template,provisionId})=>{
   if(!members.some(m=>m.id===provisionId))members.push({id:provisionId,role:template.role,name});
  },setDirectSuperior:async(p,v)=>edges.set(v.subordinate,v.superior)};
 const op=createTeamOperator({service,talentCatalog:catalog,authorize:async()=>true,authorizeTalent:async()=>true});
 const q={projectKey:'p',templateId:'development-design',revision:0};
 const preview=await op({},{...q,action:'previewTeamRecruitment'});
 assert.equal(preview.ready,true);assert.deepEqual(preview.slots.map(s=>s.role),['lead','designer','developer','qa']);
 const req={...q,action:'recruitTeam',operationId:randomUUID(),talentRevisions:Object.fromEntries(preview.slots.map(s=>[s.id,s.talentRevision]))};
 await assert.rejects(op({},{...req,revision:1}),/stale_team_template/);
 assert.equal((await op({},req)).created,4);assert.equal((await op({},req)).created,0);
 assert.equal(members.length,4);assert.equal(edges.get(members[1].id),members[0].id);
 assert.deepEqual(catalog.get('designer').skills,[]);
 assert.deepEqual(catalog.get('designer').requestedCapabilities,[]);
});

test('employee details separate display methods from current authorization and skill content',async t=>{
 const role='designer',member={role,id:'m',generation:3,state:'working',task_id:'t'};
 const profile={projectKey:'p',role,skills:['style'],responsibilities:'Custom',requestedCapabilities:['read','write']};
 const registry=openTeamSkillRegistry(':memory:');t.after(()=>registry.close());
 registry.register({projectKey:'p',id:'style',version:'2',content:'设计'});registry.approve('p','style','2');
 const grants=['project','task','session'].map((kind,i)=>({kind,subject:['p','t','m:3'][i],capabilities:i===2?['read']:['read','write']}));
 const service={board:()=>({projectType:'development',members:[member],roleProfiles:[profile],skills:registry.list('p'),workspaces:[],capabilityGrants:grants})};
 const run=createTeamOperator({service,authorize:async()=>true});
 const read=()=>run({},{action:'board',projectKey:'p'});
 const board=await read();
 assert.deepEqual(board.taskPermissions.m,['read']);
 assert.equal(board.roleDetails.designer.customized,true);
 assert.equal(board.skills[0].bytes,6);assert.equal(board.skills[0].content,undefined);
 member.generation++;assert.deepEqual((await read()).taskPermissions.m,[]);
 const el=tag=>({tag,dataset:{},children:[],append(...v){this.children.push(...v);},prepend(...v){this.children.unshift(...v);},setAttribute(){},addEventListener(){},classList:{contains:()=>false}});
 const doc={body:el('body'),createElement:el,createElementNS:(_,tag)=>el(tag)};
 const old=globalThis.document;globalThis.document=doc;
 t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old;});
 const ui=createRoleSkillsUI({doc,getContext:()=>({board,project:'p'})});
 const root=el('div');ui.render(root,role,'UI/UX',board.members[0]);
 const flat=n=>[n.textContent,...n.children.flatMap(flat)];
 const texts=flat(root);
 for(const s of ['交付成果','体验审查','多端适配','高保真设计','交互原型','项目技能','版本 2 · 6 B','read','查看文档'])assert.ok(texts.includes(s),s);
 assert.ok(!texts.includes('write'));
});
