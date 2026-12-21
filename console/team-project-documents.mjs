import {realpath} from 'node:fs/promises';
import {isAbsolute} from 'node:path';
import {executionCommand,executionEnvironment,GIT_ARGS,redactExecutionOutput} from '../integrations/chatgpt-openclaw/project-execution-command.mjs';

const commitHash=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const segment=/^[\p{L}\p{N}_-][\p{L}\p{N} _.-]{0,99}$/u;
const safePath=p=>typeof p==='string'&&p.length<=360&&(p==='README.md'||p.startsWith('docs/')&&p.endsWith('.md')&&p.split('/').every(v=>segment.test(v)));
const maxFile=65536,maxEntries=100;
const blank=state=>({state,commit:null,documents:[],truncated:false});

export function createTeamProjectDocuments({resolve,authorize,run=executionCommand}){
 if(typeof resolve!=='function'||typeof authorize!=='function')throw Error('project_documents_dependencies_required');
 async function git(path,args,limit){
  const env={...executionEnvironment(),GIT_OPTIONAL_LOCKS:'0',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',
   GIT_CONFIG_COUNT:'0',GIT_ALLOW_PROTOCOL:'',GIT_PROTOCOL_FROM_USER:'0'};
  delete env.SSH_AUTH_SOCK;
  const r=await run('/usr/bin/git',[...GIT_ARGS,'-c','credential.helper=',...args],{cwd:path,limit,timeout:4000,env});
  if(!r.ok||r.truncated||r.processGroupAbsent!==true||typeof r.stdout!=='string')throw Error('project_documents_read_failed');
  return r.stdout;
 }
 async function scope(projectKey){
  if(await authorize(projectKey)!==true)throw Error('project_not_authorized');
  const proof=await resolve(projectKey);
  if(!proof||proof.state!=='ready')return {state:proof?.state??'no_checkout'};
  if(proof.projectKey!==projectKey||!isAbsolute(proof.path??'')||!commitHash.test(proof.commit??''))throw Error('project_documents_scope_unverified');
  if(await realpath(proof.path)!==proof.path||
   (await git(proof.path,['rev-parse','--show-toplevel'],4096)).trim()!==proof.path||
   (await git(proof.path,['rev-parse','--verify','HEAD^{commit}'],4096)).trim()!==proof.commit)throw Error('project_documents_scope_changed');
  return proof;
 }
 async function entries(proof){
  const raw=await git(proof.path,['--literal-pathspecs','ls-tree','-r','-z','-l',proof.commit,'--','README.md','docs'],524288);
  const docs=[];
  for(const row of raw.split('\0')){
   const match=/^100(?:644|755) blob ([a-f0-9]{40}|[a-f0-9]{64}) +([0-9]+)\t(.+)$/u.exec(row);
   if(!match||!safePath(match[3]))continue;
   const sizeBytes=Number(match[2]);if(!Number.isSafeInteger(sizeBytes))continue;
   docs.push({id:match[1],path:match[3],sizeBytes,previewable:sizeBytes<=maxFile});
  }
  return docs;
 }
 async function unchanged(p,prior){
  const now=await scope(p);
  if(now.state!=='ready'||now.path!==prior.path||now.commit!==prior.commit)throw Error('project_documents_scope_changed');
 }
 return {
  async list(projectKey){
   const proof=await scope(projectKey);
   if(proof.state!=='ready')return blank(proof.state);
   const docs=await entries(proof);await unchanged(projectKey,proof);
   return {state:docs.length?'ready':'no_documents',commit:proof.commit,truncated:docs.length>maxEntries,
    documents:docs.slice(0,maxEntries).map(({id,...doc})=>doc)};
  },
  async read(projectKey,{path,expectedCommit}={}){
   if(!safePath(path)||!commitHash.test(expectedCommit??''))throw Error('invalid_project_document');
   const proof=await scope(projectKey);
   if(proof.state!=='ready'||proof.commit!==expectedCommit)throw Error('project_documents_scope_changed');
   const item=(await entries(proof)).slice(0,maxEntries).find(d=>d.path===path);
   if(!item)throw Error('project_document_not_listed');
   if(!item.previewable)throw Error('project_document_too_large');
   const source=await git(proof.path,['cat-file','blob',item.id],maxFile);
   if(source.includes('\0')||source.includes('\uFFFD')||Buffer.byteLength(source)!==item.sizeBytes)throw Error('project_document_not_text');
   await unchanged(projectKey,proof);
   const content=redactExecutionOutput(source);
   return {path,commit:proof.commit,content,redacted:content!==source};
  }
 };
}
