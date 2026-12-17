import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,symlink,rm,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {authorizeShellDirectory,assertUnprivilegedShellIdentity,containsPath} from '../integrations/chatgpt-openclaw/shell-policy.mjs';

test('canonical directory grants reject sibling and symlink escapes',async t=>{
 const base=await mkdtemp(join(tmpdir(),'openclaw-shell-policy-'));
 t.after(()=>rm(base,{recursive:true,force:true}));
 const root=join(base,'project'),outside=join(base,'project-other'),nested=join(root,'src');
 await mkdir(nested,{recursive:true});await mkdir(outside);
 await symlink(outside,join(root,'escape'));
 assert.equal((await authorizeShellDirectory({projectRoot:root,cwd:nested})).cwd,await realpath(nested));
 assert.equal((await authorizeShellDirectory({projectRoot:root})).cwd,await realpath(root));
 for(const cwd of [outside,join(root,'escape'),join(root,'..','project-other')]){
  await assert.rejects(authorizeShellDirectory({projectRoot:root,cwd}),/directory_approval_required/);
 }
 assert.equal((await authorizeShellDirectory({projectRoot:root,approvedRoots:[outside],cwd:outside})).cwd,await realpath(outside));
 await assert.rejects(authorizeShellDirectory({projectRoot:root,cwd:'src'}),/invalid_directory/);
 assert.equal(containsPath('/project','/project-other'),false);
});

test('execution identity must be non-root',()=>{
 for(const uid of [0,-1,undefined,null,'501'])assert.throws(()=>assertUnprivilegedShellIdentity(uid===undefined?NaN:uid),/privileged_execution_denied/);
 assert.doesNotThrow(()=>assertUnprivilegedShellIdentity(501));
});
