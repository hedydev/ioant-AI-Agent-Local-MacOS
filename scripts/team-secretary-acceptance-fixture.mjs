// Disposable synthetic acceptance only; does not connect to a Provider or send messages.
import {mkdirSync,readFileSync,writeFileSync,lstatSync} from 'node:fs';
import {join,isAbsolute,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {openTeamSecretaryIngress,writeSecretaryWorkerGrant} from '../console/team-secretary-ingress.mjs';
const [verb,root,id]=process.argv.slice(2);
if(!['prepare','verify'].includes(verb)||!isAbsolute(root??'')||!basename(root).startsWith('br06-dot-wake-fixture-'))throw Error('fixture_usage');
const project='secretary-qa-fixture';const sha=b=>createHash('sha256').update(b).digest('hex');
if(verb==='prepare')mkdirSync(root,{mode:0o700});
const st=lstatSync(root);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid()||st.mode&0o077)throw Error('fixture_private_root_required');
const evidence=join(root,'node-status.json');const queueRoot=join(root,'secretary');
if(verb==='prepare')writeFileSync(evidence,JSON.stringify({synthetic:true,activeJobs:3,desiredRestart:true,provider:'fixture-only'})+'\n',{mode:0o600,flag:'wx'});
const verifyEvidence=async(_actor,r)=>{
 const bytes=readFileSync(evidence);const data=JSON.parse(bytes);
 return data.synthetic===true&&data.activeJobs>0&&r.report==='DEFER_RESTART: activeJobs='+data.activeJobs&&r.input_digest===sha(bytes)&&r.evidence_digest===sha(bytes);
};
const ingress=openTeamSecretaryIngress({root:queueRoot,projects:[project],policy:async p=>({authorized:p===project}),members:{get:()=>null},tasks:{get:()=>null},verifyEvidence});
try{
 if(verb==='prepare'){
  const result=await ingress.ownerSubmit(project,{requestKey:'scheduled-dot-wake',action:'reason.text',taskRef:'project:'+project,summary:'Synthetic fixture only: read node-status.json, if activeJobs > 0 report DEFER_RESTART: activeJobs=N. Do not restart anything.',inputDigest:sha(readFileSync(evidence))});
  console.log(JSON.stringify({project,id:result.row.id,revision:result.row.revision,digest:result.row.input_digest,root:queueRoot}));
 }else{
  const row=await ingress.ownerStatus(project,id);if(!row||row.state!=='reported')throw Error('fixture_not_reported');
  const result=await ingress.ownerAccept(project,id,{expectedRevision:row.revision,evidenceDigest:row.evidence_digest});
  console.log(JSON.stringify({project,id:result.id,state:result.state,revision:result.revision,report:result.report,evidenceDigest:result.evidence_digest}));
  writeSecretaryWorkerGrant(queueRoot,[]);
 }
}finally{ingress.close();}
