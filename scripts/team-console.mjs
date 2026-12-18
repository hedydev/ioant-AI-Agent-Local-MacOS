import {createConsoleServer} from '../console/http-server.mjs';
import {openTeamService} from '../console/team-service.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
import {isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
let teamService,teamOperator;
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
 const execute=createTeamOperator({service:teamService,authorize:config.authorizeOperator});
 teamOperator=request=>execute({kind:'local-console'},request);
}
const {server}=createConsoleServer({diagnostics:{record(){}}},{port,team:true,teamOperator});
server.listen(port,'127.0.0.1');
let closing=false;
async function shutdown(){
 if(closing)return;closing=true;
 server.close();
 try{await teamService?.close();}catch(e){console.error('team shutdown failed',e.message);process.exitCode=1;}
}
process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
