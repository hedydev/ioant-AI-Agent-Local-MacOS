import {homedir} from 'node:os';
import {join} from 'node:path';
import {privateRead,privateWrite} from '../../console/private-files.mjs';
import {executionCommand} from './project-execution-command.mjs';
const defaultDir=join(homedir(),'Library/Application Support/ioant-openclaw-ops/aws-inventory');
export async function awsSettings(dir=defaultDir){try{return JSON.parse(await privateRead(join(dir,'settings.json')));}catch(e){if(e.code!=='ENOENT')throw e;return {profile:'hedydev-sg',region:'ap-southeast-1',refreshHours:0};}}
export async function awsAuth(command=executionCommand,dir=defaultDir){const s=await awsSettings(dir);const r=await command('/usr/local/bin/aws',['sts','get-caller-identity','--profile',s.profile,'--region',s.region,'--output','json','--no-cli-pager'],{timeout:12000,limit:8192});return r.ok;}
export const awsTools=[{name:'openclaw_aws_inventory',description:'Persistent AWS server module: read cached servers, bundle monthly estimates and current-month traffic with timestamps; refresh only with existing local AWS CLI authentication. No login attempt, provisioning, deployment or paid benchmarks. Fresh chats should query this before recommending hosting.',inputSchema:{type:'object',properties:{refresh:{type:'boolean'}},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:true}}];
export async function awsInventory(input={}, {command=executionCommand,dir=defaultDir}={}){
 if(Object.keys(input).some(k=>k!=='refresh')||input.refresh!==undefined&&typeof input.refresh!=='boolean')return {state:'blocked',reason:'invalid_aws_query'};
 let old=null;try{old=JSON.parse(await privateRead(join(dir,'snapshot.json')));}catch(e){if(e.code!=='ENOENT')return {state:'blocked',reason:'aws_cache_unavailable'};}
 const settings=await awsSettings(dir);
 if(!input.refresh)return {state:'aws_inventory',snapshot:old,settings,stale:!old||Date.now()-Date.parse(old.checkedAt)>86400000};
 if(!await awsAuth(command,dir))return {state:'login_required',snapshot:old,settings,message:'AWS CLI authorization unavailable. Log in manually; cached snapshot retained. No remote refresh performed.'};
 const query=async(service,action,args=[])=>{
 const r=await command('/usr/local/bin/aws',[service,action,...args,'--profile',settings.profile,'--region',service==='ce'?'us-east-1':settings.region,'--output','json','--no-cli-pager'],{timeout:20000,limit:262144});
 if(!r.ok||r.truncated)return null;try{return JSON.parse(r.stdout);}catch{return null;}
 };
 const instances=await query('lightsail','get-instances');
 if(!instances)return {state:'refresh_failed',snapshot:old,reason:'lightsail_inventory_unavailable'};
 const bundles=await query('lightsail','get-bundles');
 const now=new Date(),start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
 const servers=[];
 for(const i of instances.instances??[]){
 const bundle=bundles?.bundles?.find(b=>b.bundleId===i.bundleId);
 const traffic={};
 for(const metric of ['NetworkIn','NetworkOut']){
 const d=await query('lightsail','get-instance-metric-data',['--instance-name',i.name,'--metric-name',metric,'--period','86400','--start-time',start.toISOString(),'--end-time',now.toISOString(),'--unit','Bytes','--statistics','Sum']);
 traffic[metric]=d?.metricData?d.metricData.reduce((s,x)=>s+(x.sum??0),0):null;
 }
 servers.push({name:i.name,provider:'aws-lightsail',region:i.location?.regionName,availabilityZone:i.location?.availabilityZone,state:i.state?.name,publicIp:i.publicIpAddress,privateIp:i.privateIpAddress,username:i.username,bundleId:i.bundleId,cpuCount:i.hardware?.cpuCount,ramGiB:i.hardware?.ramSizeInGb,disks:i.hardware?.disks?.map(d=>({sizeGiB:d.sizeInGb,isSystemDisk:d.isSystemDisk})),blueprint:i.blueprintName,monthlyBundleEstimateUSD:bundle?.price??null,transferAllowanceGiB:i.networking?.monthlyTransfer?.gbPerMonthAllocated??bundle?.transferPerMonthInGb??null,trafficBytes:traffic,trafficPeriodStart:start.toISOString(),tags:i.tags??[]});
 }
 const ec2=await query('ec2','describe-instances');
 const ec2Servers=ec2?.Reservations?.flatMap(r=>r.Instances??[]).map(i=>({id:i.InstanceId,name:i.Tags?.find(t=>t.Key==='Name')?.Value??i.InstanceId,state:i.State?.Name,instanceType:i.InstanceType,publicIp:i.PublicIpAddress,availabilityZone:i.Placement?.AvailabilityZone}))??null;
 const billing=await query('ce','get-cost-and-usage',['--time-period','Start='+start.toISOString().slice(0,10)+',End='+new Date(now.getTime()+86400000).toISOString().slice(0,10),'--granularity','MONTHLY','--metrics','UnblendedCost']);
 const monthBill=billing?.ResultsByTime?.[0];
 const snapshot={currentMonthBill:monthBill?{amount:monthBill.Total?.UnblendedCost?.Amount,unit:monthBill.Total?.UnblendedCost?.Unit,estimated:monthBill.Estimated,scope:'AWS account billing period; not per-server or region allocation'}:null,checkedAt:now.toISOString(),region:settings.region,servers,ec2Servers,monthlyBundleEstimateUSD:servers.reduce((s,i)=>s+(i.monthlyBundleEstimateUSD??0),0),costScope:'Lightsail bundle estimates only; excludes tax, snapshots, disks, Route53, transfer overage and EC2. Not actual billing.',trafficScope:'UTC calendar month so far; daily AWS Sum metrics can lag. Null means unavailable, not zero.',discoveryScope:'Configured account/profile and region only. No claim of all-account/all-region coverage.'};
 await privateWrite(join(dir,'snapshot.json'),snapshot);return {state:'aws_inventory',snapshot,settings,stale:false};
}
let refreshing=false,lastAttempt=0;
export function startAwsRefresh(){const timer=setInterval(async()=>{if(refreshing)return;refreshing=true;try{const s=await awsSettings();if(s.refreshHours>0){const c=await awsInventory();if(!c.snapshot||Date.now()-Date.parse(c.snapshot.checkedAt)>s.refreshHours*3600000){if(Date.now()-lastAttempt>=s.refreshHours*3600000){lastAttempt=Date.now();await awsInventory({refresh:true});}}}}catch{}finally{refreshing=false;}},60000);timer.unref();return timer;}
export async function saveAwsSchedule(input,{dir=defaultDir}={}){if(Object.keys(input).some(k=>k!=='refreshHours')||![0,6,12,24].includes(input.refreshHours))throw Error('invalid_aws_schedule');const s={...await awsSettings(dir),refreshHours:input.refreshHours};await privateWrite(join(dir,'settings.json'),s);return {state:'saved',settings:s};}
