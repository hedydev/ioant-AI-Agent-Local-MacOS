import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createTeamProjectDocuments} from '../console/team-project-documents.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
function fixture(t){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'team-docs-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const git=(d,...args)=>execFileSync('/usr/bin/git',['-C',d,'-c','user.name=Docs Test','-c','user.email=docs@example.invalid','-c','core.hooksPath=/dev/null','-c','commit.gpgsign=false',...args],{encoding:'utf8'}).trim();
 const repos=new Map();
 for(const projectKey of ['a','b']){
  const path=join(dir,projectKey);
  mkdirSync(join(path,'docs','nested'),{recursive:true});git(path,'init','--quiet');
  writeFileSync(join(path,'README.md'),'# '+projectKey+' committed\n');
  writeFileSync(join(path,'docs','nested','notes.md'),'committed notes '+projectKey+'\n');
  writeFileSync(join(path,'docs','big.md'),'x'.repeat(65537));writeFileSync(join(path,'private.md'),'Never listed');
  symlinkSync('../private.md',join(path,'docs','linked.md'));
  git(path,'add','.');git(path,'commit','--quiet','-m','Initial docs');
  writeFileSync(join(path,'README.md'),'uncommitted text');
  repos.set(projectKey,{state:'ready',projectKey,path,commit:git(path,'rev-parse','HEAD')});
 }
 return repos;
}
test('committed markdown only; deny symlinks, paths outside policy, dirty files and wrong commit',async t=>{
 const repos=fixture(t);
 const docs=createTeamProjectDocuments({resolve:async p=>repos.get(p),authorize:async p=>p==='a'});
 const listed=await docs.list('a');
 assert.equal(listed.state,'ready');assert.deepEqual(listed.documents.map(d=>d.path),['README.md','docs/big.md','docs/nested/notes.md']);
 const read=(path,expectedCommit=listed.commit)=>docs.read('a',{path,expectedCommit});
 assert.equal((await read('README.md')).content,'# a committed\n');
 await assert.rejects(read('docs/linked.md'),/not_listed/);
 await assert.rejects(read('docs/../README.md'),/invalid_project_document/);
 await assert.rejects(read('docs/big.md'),/too_large/);
 await assert.rejects(read('README.md',repos.get('b').commit),/scope_changed/);
 await assert.rejects(docs.list('b'),/project_not_authorized/);
});
test('refuses another project checkout, changed scope, and distinguishes missing checkout or initial commit',async t=>{
 const repos=fixture(t);
 await assert.rejects(createTeamProjectDocuments({resolve:async()=>repos.get('b'),authorize:async()=>true}).list('a'),/scope_unverified/);
 let turn=0;
 await assert.rejects(createTeamProjectDocuments({resolve:async()=>++turn===1?repos.get('a'):{state:'no_checkout'},authorize:async()=>true}).list('a'),/scope_changed/);
 const empty=createTeamProjectDocuments({resolve:async p=>p==='empty'?{state:'no_commit'}:null,authorize:async()=>true});
 assert.equal((await empty.list('empty')).state,'no_commit');
 assert.equal((await empty.list('missing')).state,'no_checkout');
});
test('operator authorizes exact project and actions, rejects extra paths and unrelated reads',async()=>{
 const seen=[];const op=createTeamOperator({service:{listProjectDocuments:async p=>{seen.push(p);return {state:'ready'};},readProjectDocument:async(p,args)=>({p,...args})},authorize:async(principal,{projectKey,action})=>principal?.kind==='local-console'&&projectKey==='a'&&action==='listProjectDocuments'});
 assert.deepEqual(await op({kind:'local-console'},{action:'listProjectDocuments',projectKey:'a'}),{state:'ready'});
 await assert.rejects(op({kind:'local-console'},{action:'listProjectDocuments',projectKey:'b'}),/operator_access_denied/);
 await assert.rejects(op({kind:'local-console'},{action:'listProjectDocuments',projectKey:'a',directory:'/tmp'}),/invalid_operator_action/);
 await assert.rejects(op({kind:'local-console'},{action:'readProjectDocument',projectKey:'a',path:'README.md',expectedCommit:'a'.repeat(40)}),/operator_access_denied/);
 assert.deepEqual(seen,['a']);
});
