// Private workbench bridge. No patch parameter is exposed on the public MCP tool.
import {createHash} from 'node:crypto'
import {cp,lstat,readFile,readlink,realpath,writeFile} from 'node:fs/promises'
import {dirname,join,resolve,sep} from 'node:path'
import {constants} from 'node:fs'
import {repositoryPath} from './repository-task.mjs'

const hash=x=>createHash('sha256').update(x).digest('hex')
export function checkedCandidate(p,commit){
 const {path,before,after,revision,tree,hash:original}=p
 if(revision!==commit||!/^[a-f0-9]{40}$/.test(tree)||!/^[a-f0-9]{64}$/.test(original)||
  !repositoryPath(path)||!/^([\p{L}\p{N} _-][\p{L}\p{N} ._-]*\/)*[\p{L}\p{N}_ -][\p{L}\p{N} ._-]*\.(md|tsx?|jsx?|mjs|swift|py|rs|go|css|html)$/iu.test(path)||
  typeof before!=='string'||!before.trim()||typeof after!=='string'||before===after||
  Buffer.byteLength(JSON.stringify([before,after]))>24000)throw Error('invalid_candidate')
 return {path,before,after,revision,tree,hash:original}
}
async function copyDependencies(source,dir){
 const modules=join(source,'node_modules')
 const stat=await lstat(modules).catch(e=>{if(e.code!=='ENOENT')throw e})
 if(!stat)return false
 if(!stat.isDirectory()||await realpath(modules)!==modules)throw Error('invalid_dependency_root')
 await cp(modules,join(dir,'node_modules'),{recursive:true,force:false,errorOnExist:true,verbatimSymlinks:true,mode:constants.COPYFILE_FICLONE,
  filter:async path=>{
   const s=await lstat(path)
   if(s.isSymbolicLink()){
    const link=await readlink(path)
    if(link.startsWith('/')||!resolve(dirname(path),link).startsWith(source+sep))throw Error('external_dependency_link')
   }else if(!s.isFile()&&!s.isDirectory())throw Error('invalid_dependency_entry')
   return true
  }})
 return true
}
export async function stageCandidate({source,repo,plan,patch,git}){
 const c=checkedCandidate(patch,plan.commit)
 if(plan.steps.some(s=>s.script===c.path))throw Error('candidate_changes_task_entry')
 const file=join(repo,c.path)
 const stat=await lstat(file)
 if(!stat.isFile()||stat.nlink!==1||await realpath(file)!==file)throw Error('invalid_candidate_file')
 const text=await readFile(file,'utf8')
 if(hash(text)!==c.hash||text.indexOf(c.before)<0||text.indexOf(c.before)!==text.lastIndexOf(c.before))throw Error('candidate_source_changed')
 await writeFile(file,text.replace(c.before,()=>c.after))
 await git('candidate_stage',['add','--',c.path])
 await git('candidate_check',['diff','--cached','--check'])
 if((await git('candidate_tree',['write-tree'])).stdout.trim()!==c.tree)throw Error('candidate_tree_mismatch')
 return {tree:c.tree,path:c.path,base:plan.commit,dependencies:await copyDependencies(source,repo)}
}
