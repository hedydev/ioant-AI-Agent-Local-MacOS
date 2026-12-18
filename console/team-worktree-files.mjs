import {lstat,realpath,open,rename,unlink} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
const digest=b=>createHash('sha256').update(b).digest('hex');
// Requires an externally enforced exclusive workspace lease, including
// exclusion of shell processes and revocation during the entire operation.
export function createTeamWorktreeFiles({assertExclusive}={}){
 if(typeof assertExclusive!=='function')throw Error('exclusive_workspace_guard_required');
 async function locate(lease,path){
  if(await assertExclusive(lease)!==true)throw Error('exclusive_workspace_required');
  if(typeof path!=='string'||path.includes('\\')||path.split('/').some(p=>!p||p==='.'||p==='..'||p.toLowerCase()==='.git')||/[\x00-\x1f]/.test(path))throw Error('invalid_worktree_path');
  const root=await realpath(lease.path);
  if(root!==lease.path)throw Error('noncanonical_workspace');
  let file=root;
  const parts=path.split('/');
  for(let i=0;i<parts.length;i++){
   file=join(file,parts[i]);const st=await lstat(file);
   if(st.isSymbolicLink()||(i<parts.length-1?!st.isDirectory():!st.isFile()||st.nlink!==1))throw Error('unsafe_worktree_path');
  }
  return file;
 }
 async function read(lease,path){
  const file=await locate(lease,path),fd=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{const st=await fd.stat();if(!st.isFile()||st.nlink!==1||st.size>1048576)throw Error('unsafe_worktree_file');
   const b=await fd.readFile();if(b.length>1048576||b.includes(0))throw Error('invalid_worktree_text');
   return {file,mode:st.mode&0o777,content:new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(b),digest:digest(b)};
  }finally{await fd.close();}
 }
 return {
  async readFile(lease,path){return (await read(lease,path)).content;},
  async compareAndWrite(lease,path,{expectedDigest,content}){
   const old=await read(lease,path);
   if(old.digest!==expectedDigest||typeof content!=='string'||Buffer.byteLength(content)>1048576||content.includes('\0'))throw Error('worktree_compare_failed');
   const temp=join(dirname(old.file),'.oc-write-'+randomUUID());
   let created=false;
   try{
    const fd=await open(temp,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,old.mode);created=true;
    try{await fd.writeFile(content,'utf8');await fd.chmod(old.mode);await fd.sync();}finally{await fd.close();}
    if((await read(lease,path)).digest!==expectedDigest)throw Error('worktree_compare_failed');
    await rename(temp,old.file);created=false;
    const final=await read(lease,path);
    if(final.digest!==digest(content))throw Error('worktree_write_unverified');
    return {verified:true,digest:final.digest};
   }finally{if(created)await unlink(temp);}
  }
 };
}
