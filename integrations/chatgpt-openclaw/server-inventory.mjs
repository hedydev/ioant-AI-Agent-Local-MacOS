import {awsAuth} from './aws-inventory.mjs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {privateRead,privateWrite,privateJsonFiles} from '../../console/private-files.mjs';
import {executionCommand} from './project-execution-command.mjs';
const root=join(homedir(),'Library/Application Support/ioant-openclaw-ops/server-inventory');
const id=/^[a-z][a-z0-9-]{0,47}$/;
const safe=/^[A-Za-z0-9][A-Za-z0-9_.@-]{0,180}$/;
// Fixed remote read-only probe: no application configuration, environment or logs.
export const probeScript=`python3 - <<'PY'
import json,os,subprocess,time
r={'cpuCount':os.cpu_count()}
def run(a):
 try:return subprocess.check_output(a,stderr=subprocess.DEVNULL,timeout=5,text=True).strip()
 except:return ''
r['architecture']=run(['uname','-m']);r['kernel']=run(['uname','-r'])
r['hostname']=run(['hostname'])[:120]
r['addresses']=run(['hostname','-I']).split()[:12]
try:
 for line in open('/etc/os-release'):
  if line.startswith('PRETTY_NAME='):r['osName']=line.split('=',1)[1].strip().strip(chr(34))[:160];break
except OSError:pass
r['loadAverage']=list(os.getloadavg())
m={}
for l in open('/proc/meminfo'):
 k,v=l.split(':',1)
 if k in ['MemTotal','MemAvailable']:m[k]=int(v.split()[0])*1024
r['memory']=m
v=os.statvfs('/');r['rootDisk']={'totalBytes':v.f_blocks*v.f_frsize,'availableBytes':v.f_bavail*v.f_frsize}
r['services']=run(['systemctl','list-units','--type=service','--state=running','--no-legend','--no-pager','--plain']).splitlines()
r['services']=[x.split()[0] for x in r['services']][:100]
r['listeners']=run(['ss','-H','-lntu']).splitlines()[:100]
r['containers']=run(['docker','ps','--format','{{.Names}} | {{.Image}} | {{.Status}} | {{.Ports}}']).splitlines()[:50]
r['observedAt']=time.time();print(json.dumps(r))
PY`;
export const serverTools=[
 {name:'openclaw_servers',description:'Discover persistent registered AWS/SSH servers, project roles and timestamped cached resource/service observations. Call before recommending project hosting; cached SSH health is not AWS instance state or a benchmark.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}},
 {name:'openclaw_server_inspect',description:'Connect from this Mac using existing SSH credentials to one registered server. Fixed bounded read-only CPU, memory, disk, running systemd services, listeners and accessible Docker inventory. No model or arbitrary remote command. Failure is SSH unavailable, not proof server is stopped.',inputSchema:{type:'object',properties:{server_id:{type:'string',pattern:id.source}},required:['server_id'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:true}},
 {name:'openclaw_server_register',description:'Register a user-requested existing SSH target in the persistent local server catalog, without changing remote access or provisioning AWS. Future chats discover it immediately. Credentials stay in existing local SSH config/key files. Registration does not authorize deployments.',inputSchema:{type:'object',properties:{server_id:{type:'string',pattern:id.source},ssh_target:{type:'string'},name:{type:'string',maxLength:100},purpose:{type:'string',maxLength:300},kind:{type:'string',enum:['aws','local'],description:'Local existing SSH host or AWS-managed host (default AWS). Immutable after registration.'},projects:{type:'array',items:{type:'string',maxLength:80},maxItems:30}},required:['server_id','ssh_target','name'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}}
];
export async function inventoryTool(name,input,{dir=root,command=executionCommand}={}){
 try{
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('invalid_server_input');
 if(name==='openclaw_servers'){
 if(Object.keys(input).length)throw Error('invalid_server_input');
 const servers=[];
 for(const f of await privateJsonFiles(dir,200)){const r=JSON.parse(await privateRead(f.path));servers.push({...r,stale:!r.checkedAt||Date.now()-Date.parse(r.checkedAt)>300000});}
 return {state:'servers',servers,scope:'Registered SSH targets only; availability and services are timestamped observations. No AWS provisioning or benchmark. Unknown project ownership must be confirmed.'};
 }
 if(!id.test(input.server_id??''))throw Error('invalid_server_id');
 const path=join(dir,input.server_id+'.json');
 if(name==='openclaw_server_register'){
 if(Object.keys(input).some(k=>!['server_id','ssh_target','name','purpose','projects','kind'].includes(k))||input.kind!==undefined&&!['aws','local'].includes(input.kind)||!safe.test(input.ssh_target??'')||typeof input.name!=='string'||!input.name.length||input.name.length>100||input.purpose!==undefined&&(typeof input.purpose!=='string'||input.purpose.length>300)||input.projects!==undefined&&(!Array.isArray(input.projects)||input.projects.length>30||input.projects.some(x=>typeof x!=='string'||x.length>80)))throw Error('invalid_server_registration');
 let old;try{old=JSON.parse(await privateRead(path));}catch(e){if(e.code!=='ENOENT')throw e;}
 if(old&&(old.ssh_target!==input.ssh_target||(input.kind!==undefined&&input.kind!==(old.kind??'aws'))))throw Error('server_target_change_requires_local_review');
 const record={...old,...input,kind:old?.kind??input.kind??'aws',registeredAt:old?.registeredAt??new Date().toISOString()};await privateWrite(path,record);return {state:'registered',server:record};
 }
 if(name!=='openclaw_server_inspect'||Object.keys(input).some(k=>k!=='server_id'))throw Error('invalid_server_input');
 const r=JSON.parse(await privateRead(path));if(!safe.test(r.ssh_target))throw Error('invalid_ssh_target');
 if(r.kind!=='local'&&!await awsAuth(command))return {state:'login_required',reason:'local_aws_cli_authorization_required'};
 const result=await command('/usr/bin/ssh',['-T','-oBatchMode=yes','-oStrictHostKeyChecking=yes','-oConnectTimeout=8','-oConnectionAttempts=1','-oForwardAgent=no','-oClearAllForwardings=yes','-oControlMaster=no','-oControlPath=none',r.ssh_target,probeScript],{timeout:25000,limit:32768});
 let observation=null;let availability='ssh_unavailable';
 if(result.ok&&!result.truncated){try{observation=JSON.parse(result.stdout);if(!Number.isInteger(observation.cpuCount)||!Array.isArray(observation.services))throw Error();availability='reachable';}catch{availability='probe_unavailable';observation=null;}}
 const record={...r,checkedAt:new Date().toISOString(),availability,observation};await privateWrite(path,record);
 return {state:'server_observed',server:record,remoteMutationInvoked:false};
 }catch(e){return {state:'blocked',reason:/^[a-z_]+$/.test(e.message)?e.message:e.code==='ENOENT'?'server_not_registered':'server_inventory_unavailable'};}
}
