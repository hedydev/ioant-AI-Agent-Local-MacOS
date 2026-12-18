import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createTeamConfiguration} from '../console/team-alpha-adapter.mjs';
import {openTeamService} from '../console/team-service.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
test('alpha management works without a provider and dispatch is denied',async()=>{
 const root=mkdtempSync(join(tmpdir(),'team-alpha-'));
 const oldRoot=process.env.OPENCLAW_TEAM_ALPHA_ROOT,oldCatalog=process.env.OPENCLAW_TEAM_PROJECT_CATALOG;
 let service;
 try{
 process.env.OPENCLAW_TEAM_ALPHA_ROOT=root;
 process.env.OPENCLAW_TEAM_PROJECT_CATALOG=join(root,'projects.json');
 writeFileSync(process.env.OPENCLAW_TEAM_PROJECT_CATALOG,JSON.stringify({projects:[{projectKey:'alpha',label:'Alpha Project'}]}));
 const config=await createTeamConfiguration();
 service=openTeamService(config);
 for(const p of config.initialProjects)await service.registerProjectType(p.projectKey,'development');
 const execute=createTeamOperator({service,authorize:config.authorizeOperator,projectLabels:new Map([['alpha','Alpha Project']])});
 const principal={kind:'local-console'};
 const dashboard=()=>execute(principal,{action:'dashboard'});
 assert.equal((await dashboard()).projects[0].label,'Alpha Project');
 await execute(principal,{action:'createMember',projectKey:'alpha',name:'Developer',role:'developer'});
 const d=await dashboard();
 assert.equal(d.projects[0].members.length,1);
 assert.equal(d.projects[0].members[0].state,'unbound');
 await assert.rejects(execute(principal,{action:'start',projectKey:'alpha'}),/operator_access_denied/);
 await assert.rejects(execute(principal,{action:'board',projectKey:'other'}),/operator_access_denied/);
 }finally{
 await service?.close();
 if(oldRoot===undefined)delete process.env.OPENCLAW_TEAM_ALPHA_ROOT;else process.env.OPENCLAW_TEAM_ALPHA_ROOT=oldRoot;
 if(oldCatalog===undefined)delete process.env.OPENCLAW_TEAM_PROJECT_CATALOG;else process.env.OPENCLAW_TEAM_PROJECT_CATALOG=oldCatalog;
 rmSync(root,{recursive:true,force:true});
 }
});
