import {readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
const target=resolve(process.argv[2]??'');
if(!process.argv[2])throw Error('catalog_output_required');
const raw=JSON.parse(readFileSync(0,'utf8'));
if(!Array.isArray(raw.projects)||raw.projects.length>1000)throw Error('invalid_catalog');
const seen=new Set();
const projects=raw.projects.map(p=>{
 const projectKey=p.projectKey??p.project_key;
 if(typeof projectKey!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(projectKey)||seen.has(projectKey))throw Error('invalid_project_key');
 seen.add(projectKey);
 return {projectKey,label:typeof p.label==='string'&&p.label.trim()?p.label.trim().slice(0,128):projectKey};
});
mkdirSync(dirname(target),{recursive:true,mode:0o700});
const tmp=target+'.'+process.pid+'.tmp';
writeFileSync(tmp,JSON.stringify({projects,importedAt:Date.now()},null,2),{mode:0o600,flag:'wx'});
renameSync(tmp,target);
console.log(JSON.stringify({state:'catalog_imported',count:projects.length}));
