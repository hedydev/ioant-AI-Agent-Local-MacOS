import {createConsoleServer} from '../console/http-server.mjs';
import {openTeamService} from '../console/team-service.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
import {readFileSync} from 'node:fs';
import {openTeamTalentCatalog} from '../console/team-talent-catalog.mjs';
import {isAbsolute,join} from 'node:path';
import {pathToFileURL} from 'node:url';
let teamService,teamOperator,talentCatalog;
const port=Number(process.env.OPENCLAW_TEAM_CONSOLE_PORT??18521);
if(!Number.isSafeInteger(port)||port<1024||port>65535)throw Error('invalid_team_console_port');
const adapterPath=process.env.OPENCLAW_TEAM_ADAPTER_MODULE;
if(adapterPath){
 if(!isAbsolute(adapterPath))throw new Error('absolute_team_adapter_path_required');
 const adapter=await import(pathToFileURL(adapterPath).href);
 if(typeof adapter.createTeamConfiguration!=='function')throw new Error('team_adapter_factory_required');
 const config=await adapter.createTeamConfiguration();
 if(typeof config.authorizeOperator!=='function')throw new Error('team_operator_authorizer_required');
 teamService=openTeamService(config);
 for(const p of config.initialProjects??[]){if(!teamService.listProjects().some(x=>x.projectKey===p.projectKey))await teamService.registerProjectType(p.projectKey,'development');}
 if(typeof config.authorizeTalent==='function')talentCatalog=openTeamTalentCatalog(join(config.dataRoot,'talent-catalog.sqlite'));
 const execute=createTeamOperator({service:teamService,authorize:config.authorizeOperator,talentCatalog,authorizeTalent:config.authorizeTalent,projectLabels:new Map((config.initialProjects??[]).map(p=>[p.projectKey,p.label??p.projectKey]))});
 teamOperator=request=>execute({kind:'local-console'},request);
}
if(!teamOperator&&process.env.OPENCLAW_TEAM_PROJECT_CATALOG){
 const catalogPath=process.env.OPENCLAW_TEAM_PROJECT_CATALOG;
 if(!isAbsolute(catalogPath))throw Error('absolute_project_catalog_required');
 teamOperator=async request=>{
  const catalog=JSON.parse(readFileSync(catalogPath,'utf8'));
  if(!Array.isArray(catalog.projects))throw Error('invalid_project_catalog');
  const projects=catalog.projects.filter(p=>typeof p.projectKey==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(p.projectKey)).map(p=>({projectKey:p.projectKey,label:typeof p.label==='string'?p.label.slice(0,128):p.projectKey,unavailable:true,teamState:'not_connected'}));
  if(request.action==='dashboard')return {projects,observedAt:Date.now(),catalogMode:'snapshot'};
  throw Error('team_service_not_connected');
 };
}
const {server}=createConsoleServer({diagnostics:{record(){}}},{port,team:true,teamOperator});
server.listen(port,'127.0.0.1',()=>console.log('AI Team Console: http://127.0.0.1:'+port+'/autonomous | '+(teamService?'team service connected':'read-only / unconfigured')));
let closing=false;
async function shutdown(){
 if(closing)return;closing=true;
 server.close();
 try{await teamService?.close();talentCatalog?.close();}catch(e){console.error('team shutdown failed',e.message);process.exitCode=1;}
}
process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);

