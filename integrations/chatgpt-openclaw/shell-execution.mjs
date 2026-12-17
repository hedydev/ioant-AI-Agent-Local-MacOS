import {authorizeShellDirectory,assertUnprivilegedShellIdentity} from './shell-policy.mjs';
import {executionCommand,executionEnvironment,redactExecutionOutput} from './project-execution-command.mjs';

// Internal adapter. Do not expose to MCP until a trusted enforcement
// provider is installed. A cwd check alone is not a filesystem boundary.
export async function executeProjectShell(request,{projectRoot,approvedRoots=[],enforcement,signal,run=executionCommand}={}){
 if(!request||typeof request.command!=='string'||!request.command.trim()||request.command.length>65536||request.command.includes('\0'))throw new Error('invalid_command');
 const seconds=request.timeout_seconds??120;
 if(!Number.isInteger(seconds)||seconds<1||seconds>3600)throw new Error('invalid_timeout');
 assertUnprivilegedShellIdentity();
 const scope=await authorizeShellDirectory({projectRoot,approvedRoots,cwd:request.cwd});
 if(typeof enforcement?.prepare!=='function')throw new Error('shell_enforcement_unavailable');
 // Only trusted server configuration may supply this provider.
 const launch=await enforcement.prepare({scope,command:request.command});
 if(!launch||typeof launch.file!=='string'||!launch.file.startsWith('/')||!Array.isArray(launch.args)||!launch.args.every(a=>typeof a==='string'))throw new Error('invalid_enforcement_launch');
 const env=executionEnvironment();
 delete env.SSH_AUTH_SOCK;
 const result=await run(launch.file,launch.args,{cwd:scope.cwd,env,timeout:seconds*1000,signal});
 return {...result,stdout:redactExecutionOutput(result.stdout??''),stderr:redactExecutionOutput(result.stderr??'')};
}
