import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {executeProjectShell} from '../integrations/chatgpt-openclaw/shell-execution.mjs';

test('shell adapter requires trusted enforcement and validates requests',async t=>{
 if(!process.getuid?.()){t.skip('requires non-root execution identity');return;}
 const root=await mkdtemp(join(tmpdir(),'openclaw-shell-adapter-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 let calls=0;
 const run=async()=>{calls++;return {ok:true,stdout:'OK',stderr:''};};
 await assert.rejects(executeProjectShell({command:'echo OK'},{projectRoot:root,run}),/shell_enforcement_unavailable/);
 for(const command of ['', ' ', 'a\0b', 'a'.repeat(65537)])await assert.rejects(executeProjectShell({command},{projectRoot:root,run}),/invalid_command/);
 for(const timeout_seconds of [0,3601,1.5,'120'])await assert.rejects(executeProjectShell({command:'echo OK',timeout_seconds},{projectRoot:root,run}),/invalid_timeout/);
 assert.equal(calls,0);
});

test('shell adapter forwards canonical cwd and bounded timeout to injected runner',async t=>{
 if(!process.getuid?.()){t.skip('requires non-root execution identity');return;}
 const root=await mkdtemp(join(tmpdir(),'openclaw-shell-adapter-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const canonical=await realpath(root);
 let calls=0;
 // Mock provider tests wiring only; it does not establish sandbox safety.
 const enforcement={prepare:async({scope,command})=>{
  assert.equal(scope.cwd,canonical);assert.equal(command,'echo OK');
  return {file:'/bin/zsh',args:['-c',command]};
 }};
 const run=async(file,args,options)=>{
  calls++;assert.equal(file,'/bin/zsh');assert.deepEqual(args,['-c','echo OK']);
  assert.equal(options.cwd,canonical);assert.equal(options.timeout,15000);
  assert.equal(options.env.SSH_AUTH_SOCK,undefined);
  return {ok:true,exitCode:0,stdout:'OK',stderr:''};
 };
 const result=await executeProjectShell({command:'echo OK',timeout_seconds:15},{projectRoot:root,enforcement,run});
 assert.equal(result.ok,true);assert.equal(result.stdout,'OK');assert.equal(calls,1);
 await assert.rejects(executeProjectShell({command:'echo OK'},{projectRoot:root,run,enforcement:{prepare:async()=>({file:'zsh',args:[]})}}),/invalid_enforcement_launch/);
 assert.equal(calls,1);
});
