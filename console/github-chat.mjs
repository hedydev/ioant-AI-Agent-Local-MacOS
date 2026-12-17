import {randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const exec=promisify(execFile)
export const githubProject='ioant-g-blockUWorld'
const origin='git@github.com:hedydev/ioant-g-blockUWorld.git'

// Private temporary index, no checkout. Reuse objects from the local clone only.
export async function remoteRepo(root,callback,url=origin,baseBranch='main'){
 if(!/^[A-Za-z0-9_][A-Za-z0-9_/-]{0,127}$/.test(baseBranch)||baseBranch.includes('//'))throw Error('invalid_branch')
 const baseRef='refs/heads/'+baseBranch
 const cwd=await mkdtemp(join(tmpdir(),'oc-git-'))
 const git=async(...args)=>(await exec('/usr/bin/git',['-c','core.hooksPath=/dev/null',...args],{
  cwd,timeout:60000,maxBuffer:8000000,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_SSH_COMMAND:'/usr/bin/ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=10'}
 })).stdout
 try{
  await git('init','--bare','-q')
  await writeFile(join(cwd,'objects/info/alternates'),join(root,'.git/objects')+'\n')
  await git('fetch','--no-tags','--no-recurse-submodules',url,baseRef+':'+baseRef)
  await git('symbolic-ref','HEAD',baseRef)
  await git('read-tree','HEAD')
  const revision=(await git('rev-parse','HEAD')).trim()
  const branches=async()=>await git('ls-remote','--heads',url)
  const read=async path=>{
   const mode=(await git('ls-tree','HEAD','--',path)).slice(0,6)
   if(!['100644','100755'].includes(mode))throw Error('invalid_file')
   const data=await git('show','HEAD:'+path)
   if(data.includes('\uFFFD')||data.includes('\0')||data.length>1500000)throw Error('invalid_file')
   return {mode,data}
  }
  const prepare=async(patch,data)=>{
   if(revision!==patch.revision||!/^[a-f0-9-]{36}$/.test(patch.id))throw Error('file_changed')
   const {mode}=await read(patch.path)
   const temp=join(cwd,'replacement-'+randomUUID())
   await writeFile(temp,data)
   const blob=(await git('hash-object','-w','--no-filters',temp)).trim()
   await git('update-index','--cacheinfo',mode,blob,patch.path)
   await git('diff','--cached','--check')
   return (await git('write-tree')).trim()
  }
  const publish=async(patch,data)=>{
   const tree=await prepare(patch,data)
   if(patch.tree&&patch.tree!==tree)throw Error('candidate_tree_changed')
   if(!(await branches()).includes(revision+'\t'+baseRef+'\n'))throw Error('head_changed')
   const sha=(await git('-c','user.name=OpenClaw','-c','user.email=openclaw@localhost','commit-tree',tree,'-p',revision,'-m','Update '+patch.path)).trim()
   const branch='openclaw/'+patch.id
   const ref='refs/heads/'+branch
   await git('push','--no-follow-tags','--force-with-lease='+ref+':',url,sha+':'+ref)
   if(!(await branches()).includes(sha+'\t'+ref+'\n'))throw Error('unverified')
   return {branch,sha}
  }
  return await callback({git,revision,branches,read,publish,prepare,baseBranch})
 }finally{await rm(cwd,{recursive:true,force:true})}
}
