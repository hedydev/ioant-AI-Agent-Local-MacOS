import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {realpath} from 'node:fs/promises';
import {isAbsolute,relative,sep} from 'node:path';
import {createHash} from 'node:crypto';

const exec=promisify(execFile);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[0-9a-f]+$/.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>0;
const branch=x=>typeof x==='string'&&x.length<=128&&/^[A-Za-z0-9_-]+(?:[/.][A-Za-z0-9_-]+)*$/.test(x)&&!x.endsWith('.lock');
const scopedPath=p=>typeof p==='string'&&p.length<=240&&/^artifacts\/screenshots\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.(?:png|jpe?g)$/i.test(p);
const sha=b=>createHash('sha256').update(b).digest('hex');
const kind=p=>/\.png$/i.test(p)?'image/png':'image/jpeg';
const under=(root,p)=>{const rel=relative(root,p);return rel&&rel!=='..'&&!rel.startsWith('..'+sep)&&!isAbsolute(rel);};
const fail=code=>{throw Error(code);};
const MAX=1024*1024;
function plausibleImage(bytes,mime){
 if(mime==='image/png'){
  if(bytes.length<45||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||
     bytes.readUInt32BE(8)!==13||bytes.toString('ascii',12,16)!=='IHDR')return false;
  const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);
  return w>0&&h>0&&w<=4096&&h<=4096&&bytes.toString('ascii',bytes.length-8,bytes.length-4)==='IEND';
 }
 return bytes.length>=16&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff&&bytes.at(-2)===0xff&&bytes.at(-1)===0xd9;
}


const git=async(cwd,args,maxBuffer=8192)=>{
  try{
   const {stdout}=await exec('/usr/bin/git',['--no-optional-locks','--literal-pathspecs',...args],{cwd,encoding:'buffer',timeout:6500,maxBuffer,
    env:{PATH:'/usr/bin:/bin',HOME:'/var/empty',LANG:'C',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_COUNT:'0',
      GIT_NO_REPLACE_OBJECTS:'1',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1'}});
   return stdout;
  }catch{fail('screenshot_git_object_unverified');}
 };

async function readGitScreenshot({approvedRoot,repositoryPath,branchName,commit,artifactPath}){
  if(!isAbsolute(approvedRoot??'')||!isAbsolute(repositoryPath??'')||!branch(branchName)||!hex(commit,40)||!scopedPath(artifactPath))fail('screenshot_git_scope_invalid');
  const [base,cwd]=await Promise.all([realpath(approvedRoot),realpath(repositoryPath)]);
  if(base!==approvedRoot||cwd!==repositoryPath||!under(base,cwd)||(await git(cwd,['rev-parse','--show-toplevel'])).toString().trim()!==cwd)
   fail('screenshot_git_repository_unverified');
  const ref='refs/heads/'+branchName;
  const tip=async()=> (await git(cwd,['rev-parse','--verify',ref+'^{commit}'])).toString().trim();
  const before=await tip();
  if(!hex(before,40))fail('screenshot_git_branch_unverified');
  await git(cwd,['merge-base','--is-ancestor',commit,before]);
  const trees=(await git(cwd,['ls-tree','-z','--full-tree',commit,'--',artifactPath])).toString('utf8');
  const row=trees.match(/^100644 blob ([a-f0-9]{40})\t([^\0]+)\0$/);
  if(!row||row[2]!==artifactPath)fail('screenshot_git_regular_blob_required');
  const size=(await git(cwd,['cat-file','-s',row[1]])).toString().trim();
  if(!/^\d+$/.test(size)||Number(size)<1||Number(size)>MAX)fail('screenshot_git_size_mismatch');
  const bytes=await git(cwd,['cat-file','blob',row[1]],MAX+1);
  const mime=kind(artifactPath);
  if(bytes.length!==Number(size)||!plausibleImage(bytes,mime))fail('screenshot_git_content_mismatch');
  if(await tip()!==before)fail('screenshot_git_checkpoint_changed');
  return {bytes,size:bytes.length,sha256:sha(bytes),mime,tip,before};
}
export async function inspectGitScreenshotManifest(options){
 const {mime,size,sha256}=await readGitScreenshot(options);
 return {mime,size,sha256};
}

// Approval is recorded separately by a trusted operator/checkpoint adapter.
// The employee-facing tool only carries an opaque artifact ID, never a path.
export function createApprovedGitScreenshotResolver({approvedRoot,lookupApproval,verifyCurrentTask,resolveRepository}){
 if(!isAbsolute(approvedRoot??'')||[lookupApproval,verifyCurrentTask,resolveRepository].some(f=>typeof f!=='function'))
  fail('screenshot_git_resolver_not_configured');
 return async function resolve(input){
  const {projectKey,messageId,memberId,generation,artifactId}=input??{};
  if(![projectKey,messageId,memberId,artifactId].every(id)||!rev(generation))fail('screenshot_git_scope_invalid');
  const a=await lookupApproval({projectKey,artifactId});
  if(a?.approved!==true||a.projectKey!==projectKey||a.artifactId!==artifactId||a.messageId!==messageId||
     a.memberId!==memberId||a.generation!==generation||!id(a.taskId)||!rev(a.taskRevision)||
     !branch(a.branch)||!hex(a.commit,40)||!scopedPath(a.path)||!hex(a.sha256,64)||!Number.isSafeInteger(a.size)||
     a.size<1||a.size>MAX||a.mime!==kind(a.path))
   fail('screenshot_git_approval_unverified');
  const matches=async()=>await verifyCurrentTask({projectKey,messageId,memberId,generation,taskId:a.taskId,taskRevision:a.taskRevision,
    branch:a.branch,commit:a.commit,artifactId})===true;
  if(!await matches())fail('screenshot_git_checkpoint_changed');
  const repo=await resolveRepository(projectKey,{projectKey,messageId,memberId,generation,artifactId,taskId:a.taskId,taskRevision:a.taskRevision,branch:a.branch,commit:a.commit});
  if(repo?.verified!==true||repo.projectKey!==projectKey||!isAbsolute(repo.path??''))fail('screenshot_git_repository_unverified');
  const {bytes,size,sha256,mime,tip,before}=await readGitScreenshot({approvedRoot,repositoryPath:repo.path,branchName:a.branch,commit:a.commit,artifactPath:a.path});
  if(size!==a.size)fail('screenshot_git_size_mismatch');
  if(sha256!==a.sha256||mime!==a.mime)fail('screenshot_git_content_mismatch');
  const fresh=await lookupApproval({projectKey,artifactId});
  const pinned=['projectKey','artifactId','messageId','memberId','generation','taskId','taskRevision','branch','commit','path','sha256','size','mime'];
  if(fresh?.approved!==true||!pinned.every(k=>fresh[k]===a[k])||!await matches()||await tip()!==before)
   fail('screenshot_git_checkpoint_changed');
  const name=a.path.split('/').at(-1);
  return {verified:true,projectKey,memberId,generation,artifactId,taskId:a.taskId,branch:a.branch,commit:a.commit,name,mime:a.mime,bytes,
   manifest:{name,mime:a.mime,size:a.size,sha256:a.sha256}};
 };
}
