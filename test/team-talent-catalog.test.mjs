import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {openTeamTalentCatalog} from '../console/team-talent-catalog.mjs';
import {openTeamService} from '../console/team-service.mjs';
import {createTeamConfiguration} from '../console/team-alpha-adapter.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';

test('global templates persist; authorized recruitment is project scoped and repeat-safe',async t=>{
 const root=mkdtempSync(join(tmpdir(),'team-talent-'));
 const previous={root:process.env.OPENCLAW_TEAM_ALPHA_ROOT,catalog:process.env.OPENCLAW_TEAM_PROJECT_CATALOG};
 t.after(()=>{for(const [k,v] of [['OPENCLAW_TEAM_ALPHA_ROOT',previous.root],['OPENCLAW_TEAM_PROJECT_CATALOG',previous.catalog]])v===undefined?delete process.env[k]:process.env[k]=v;rmSync(root,{recursive:true,force:true});});
 process.env.OPENCLAW_TEAM_ALPHA_ROOT=root;process.env.OPENCLAW_TEAM_PROJECT_CATALOG=join(root,'projects.json');
 writeFileSync(process.env.OPENCLAW_TEAM_PROJECT_CATALOG,JSON.stringify({projects:[{projectKey:'a'},{projectKey:'b'}]}));
 const config=await createTeamConfiguration(),service=openTeamService(config);
 let catalog=openTeamTalentCatalog(join(root,'catalog.sqlite'));
 try{
  for(const p of ['a','b'])await service.registerProjectType(p,'development');
  let execute=createTeamOperator({service,talentCatalog:catalog,authorize:config.authorizeOperator,authorizeTalent:config.authorizeTalent});
  const op=r=>execute({kind:'local-console'},r);
  await assert.rejects(()=>execute({kind:'other'},{action:'talentCatalog'}),/operator_access_denied/);
  const template={role:'monitor',label:'系统监控',english:'System Monitor',responsibilities:'监控资源',skills:[],requestedCapabilities:['monitor.read'],expectedRevision:0};
  assert.deepEqual((await op({action:'talentCatalog'})).templates.map(x=>x.role).sort(),['audio_designer','designer','developer','devops','lead','product','qa','reviewer','writer']);
  const created=await op({action:'saveTalent',template});assert.equal(created.revision,1);
  await assert.rejects(()=>op({action:'saveTalent',template}),/stale_talent_template/);
  await assert.rejects(()=>op({action:'saveTalent',template:{...template,role:'lead'}}),/invalid_talent_template/);
  catalog.close();catalog=openTeamTalentCatalog(join(root,'catalog.sqlite'));
  execute=createTeamOperator({service,talentCatalog:catalog,authorize:config.authorizeOperator,authorizeTalent:config.authorizeTalent});
  assert.equal((await op({action:'talentCatalog'})).templates.find(x=>x.role==='monitor').revision,1);
  const request={action:'recruitTalent',projectKey:'a',role:'monitor',revision:1,name:'Monitor 1',provisionId:randomUUID()};
  let a=await op(request);assert.equal(a.id,request.provisionId);assert.equal(a.state,'unbound');assert.ok(!Object.hasOwn(a,'session_key'));
  assert.equal((await op(request)).id,a.id);
  await assert.rejects(()=>op({...request,name:'Different'}),/member_provision_conflict/);
  const board=await op({action:'board',projectKey:'a'});
  assert.equal(board.members.length,1);assert.equal(board.roleProfiles.find(p=>p.role==='monitor').responsibilities,'监控资源');assert.deepEqual(board.capabilityGrants,[]);
  assert.equal((await op({action:'board',projectKey:'b'})).members.length,0);
  await op({action:'saveTalent',template:{...template,expectedRevision:1,responsibilities:'新版职责'}});
  await assert.rejects(()=>op({...request,provisionId:randomUUID()}),/stale_talent_template/);
  await op({...request,revision:2,projectKey:'b',provisionId:randomUUID()});
  assert.equal((await op({action:'board',projectKey:'b'})).roleProfiles.find(p=>p.role==='monitor').responsibilities,'新版职责');
  assert.equal((await op({action:'board',projectKey:'a'})).roleProfiles.find(p=>p.role==='monitor').responsibilities,'监控资源');
  const lead={...request,role:'lead',revision:0,name:'Lead',provisionId:randomUUID()};
  await op(lead);await assert.rejects(()=>op({...lead,provisionId:randomUUID()}),/project_lead_exists/);
  await assert.rejects(()=>op({...request,revision:2,projectKey:'outside',provisionId:randomUUID()}),/operator_access_denied/);
  for(let i=0;i<10;i++)await op({...request,revision:2,name:'Monitor '+(i+2),provisionId:randomUUID()});
  await assert.rejects(()=>op({...request,revision:2,name:'Over capacity',provisionId:randomUUID()}),/staffing_capacity_exceeded/);
  assert.equal((await op({action:'board',projectKey:'a'})).members.length,12);
 }finally{catalog.close();await service.close();}
});

test('console assets contain every statically referenced element exactly once',async()=>{
 const {readFileSync}=await import('node:fs');
 const html=readFileSync(new URL('../console/web/team-autonomous.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../console/web/team-autonomous.js',import.meta.url),'utf8');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,new Set(ids).size,'duplicate ids');
 const dynamic=[...js.matchAll(/\bid='([a-zA-Z][\w-]*)'/g)].map(m=>m[1]);
 for(const [,id] of js.matchAll(/\$\('#([a-zA-Z][\w-]*)'\)/g))assert.equal(ids.filter(x=>x===id).length+dynamic.filter(x=>x===id).length,1,'missing or duplicate #'+id);
 assert.match(html,/<section hidden data-panel="permissions" id="advancedRoleDefaults">[^]*?<select id="role"/);
 assert.doesNotMatch(html,/<section hidden data-panel="people"><details><summary>项目岗位配置/);
 assert.doesNotMatch(html,/id="(?:createTask|taskRole)"/);
 assert.match(html,/data-panel="leader"/);
 assert.doesNotMatch(html,/id="createMember"/);
});

test('the design team can be recruited in an empty project without binding accounts or granting capabilities',async t=>{
 const root=mkdtempSync(join(tmpdir(),'br-design-team-'));
 const previous={root:process.env.OPENCLAW_TEAM_ALPHA_ROOT,catalog:process.env.OPENCLAW_TEAM_PROJECT_CATALOG};
 t.after(()=>{
  for(const [k,v] of [['OPENCLAW_TEAM_ALPHA_ROOT',previous.root],['OPENCLAW_TEAM_PROJECT_CATALOG',previous.catalog]]){
   if(v===undefined)delete process.env[k];else process.env[k]=v;
  }
  rmSync(root,{recursive:true,force:true});
 });
 process.env.OPENCLAW_TEAM_ALPHA_ROOT=root;
 process.env.OPENCLAW_TEAM_PROJECT_CATALOG=join(root,'projects.json');
 writeFileSync(process.env.OPENCLAW_TEAM_PROJECT_CATALOG,JSON.stringify({projects:[{projectKey:'studio'}]}));
 const config=await createTeamConfiguration(),service=openTeamService(config);
 const catalog=openTeamTalentCatalog(join(root,'catalog.sqlite'));
 try{
  await service.registerProjectType('studio','development');
  const execute=createTeamOperator({service,talentCatalog:catalog,authorize:config.authorizeOperator,authorizeTalent:config.authorizeTalent});
  const run=request=>execute({kind:'local-console'},{projectKey:'studio',...request});
  const plan={templateId:'development-design',revision:0};
  const preview=await run({...plan,action:'previewTeamRecruitment'});
  assert.equal(preview.ready,true);
  const request={...plan,action:'recruitTeam',operationId:randomUUID(),
   talentRevisions:Object.fromEntries(preview.slots.map(s=>[s.id,s.talentRevision]))};
  assert.equal((await run(request)).created,4);
  assert.equal((await run(request)).created,0);
  const board=await run({action:'board'});
  assert.deepEqual(board.members.map(m=>m.role).sort(),['designer','developer','lead','qa']);
  assert.ok(board.members.every(m=>m.state==='unbound'));
  assert.equal(board.roleDetails.designer.methods.length,4);
  assert.equal(board.roleDetails.designer.customized,false);
  assert.deepEqual(board.capabilityGrants,[]);
  assert.equal(board.chatCreations.length,0);
 }finally{catalog.close();await service.close();}
});
