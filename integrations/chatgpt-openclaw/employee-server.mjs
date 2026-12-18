#!/usr/bin/env node
import {isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {serve} from './server.mjs';
import {projectRoute} from './project-router.mjs';
async function main(){
 const path=process.env.OPENCLAW_EMPLOYEE_ADAPTER_MODULE;
 if(!isAbsolute(path??''))throw Error('absolute_employee_adapter_required');
 const route=projectRoute(process.argv.slice(2));
 if(route.shared!==false||route.bindings.length!==1)throw Error('dedicated_project_route_required');
 const adapter=await import(pathToFileURL(path).href);
 if(typeof adapter.createEmployeeTools!=='function')throw Error('employee_adapter_factory_required');
 const tools=await adapter.createEmployeeTools({binding:route.bindings[0]});
 if(typeof tools?.catalog!=='function'||typeof tools?.call!=='function')throw Error('employee_tools_required');
 await serve(route.bindings[0],route,{teamDevelopment:tools,employeeOnly:true});
}
main().catch(()=>{process.stderr.write('Dedicated employee MCP startup refused.\n');process.exitCode=1;});
