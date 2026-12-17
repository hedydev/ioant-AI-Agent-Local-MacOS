// Directory authorization preflight, not a process sandbox.
import {realpath,stat} from 'node:fs/promises';
import {isAbsolute,relative,sep} from 'node:path';

export function containsPath(root,target){
 const rel=relative(root,target);
 return rel===''||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep));
}

async function directory(value){
 if(typeof value!=='string'||!isAbsolute(value)||value.includes('\0'))throw new Error('invalid_directory');
 const canonical=await realpath(value);
 if(!(await stat(canonical)).isDirectory())throw new Error('invalid_directory');
 return canonical;
}

// Roots must come from trusted project enrollment and operator grants,
// never from caller-supplied authorization claims.
export async function authorizeShellDirectory({projectRoot,approvedRoots=[],cwd}){
 const root=await directory(projectRoot);
 const target=await directory(cwd??root);
 const roots=[root];
 for(const approved of approvedRoots)roots.push(await directory(approved));
 if(!roots.some(candidate=>containsPath(candidate,target)))throw new Error('directory_approval_required');
 return {cwd:target,projectRoot:root,approvedRoots:[...new Set(roots)],scope:'cwd_preflight_only'};
}

export function assertUnprivilegedShellIdentity(uid=process.getuid?.()){
 if(!Number.isInteger(uid)||uid<=0)throw new Error('privileged_execution_denied');
}
