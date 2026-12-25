import {OWNER_DM_ATTACHMENTS_BODY_LIMIT} from './team-owner-dm-attachments.mjs';
import {createTeamTailnetAccess} from './team-tailnet-access.mjs';
import {awsInventory,startAwsRefresh,saveAwsSchedule} from '../integrations/chatgpt-openclaw/aws-inventory.mjs';
import {inventoryTool} from '../integrations/chatgpt-openclaw/server-inventory.mjs';
import {removeProject} from './project-removal.mjs';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {activityReport,executionHistoryPage} from './activity.mjs';
import {boundedFetch} from './health.mjs';
import {archiveHistory} from './execution-history.mjs';

const ASSETS={
 '/servers':'servers.html','/servers.js':'servers.js','/servers.css':'servers.css',
 '/':'index.html','/app.js':'app.js','/api-client.js':'api-client.js','/i18n.js':'i18n.js',
 '/navigation.js':'navigation.js','/render.js':'render.js','/task-model.js':'task-model.js','/queue-render.js':'queue-render.js','/styles.css':'styles.css','/tokens.css':'tokens.css'
};
const TYPES={svg:'image/svg+xml; charset=utf-8',html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8'};
async function jsonBody(req,limit=4096){let text='';for await(const chunk of req){text+=chunk;if(Buffer.byteLength(text)>limit)throw Error('request_too_large');}try{const data=text?JSON.parse(text):{};if(!data||typeof data!=='object'||Array.isArray(data))throw Error();return data;}catch{throw Error('invalid_json');}}
async function ownerAttachmentBody(req){
 const announced=req.headers['content-length'];
 if(announced!==undefined&&(!/^\d+$/.test(announced)||Number(announced)>OWNER_DM_ATTACHMENTS_BODY_LIMIT))throw Error('request_too_large');
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let length=0,body='';
 for await(const chunk of req){
  length+=chunk.length;
  if(length>OWNER_DM_ATTACHMENTS_BODY_LIMIT)throw Error('request_too_large');
  body+=decoder.decode(chunk,{stream:true});
 }
 try{
  const value=JSON.parse(body+decoder.decode());
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.hasOwn(value,'action'))throw Error();
  return value;
 }catch{throw Error('invalid_json');}
}
function equal(a,b){return typeof a==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));}
export function createConsoleServer(service,{port=18489,token=randomBytes(32).toString('hex'),report=activityReport,remove=removeProject,archive=archiveHistory,history=executionHistoryPage,chat,team=false,teamOperator,teamOwnerAttachmentOperator,tailnetAccess,teamOperatorOnly=false,awsScheduling=false}={}){
 const assets=team?{'/ai-team-robot.svg':'ai-team-robot.svg','/team-office-stereo-ui.js':'team-office-stereo-ui.js','/team-office-weather-ui.js':'team-office-weather-ui.js','/team-office-decor.js':'team-office-decor.js','/team-employee-binding-health-ui.js':'team-employee-binding-health-ui.js','/team-office-cat.js':'team-office-cat.js','/team-office-leisure.js':'team-office-leisure.js','/team-office-walking.js':'team-office-walking.js','/team-office-life.js':'team-office-life.js','/team-global-dialog.js':'team-global-dialog.js','/team-office-three-runtime.js':'team-office-three-runtime.js','/team-office-three-world.js':'team-office-three-world.js','/team-office-voxel-kit.js':'team-office-voxel-kit.js','/three.module.min.js':'three.module.min.js','/three.core.min.js':'three.core.min.js','/team-office-idle-director.js':'team-office-idle-director.js','/team-office-idle.js':'team-office-idle.js','/team-office-motion.js':'team-office-motion.js','/team-screenshot-registration-ui.js':'team-screenshot-registration-ui.js','/team-screenshot-review-ui.js':'team-screenshot-review-ui.js','/team-employee-screenshot-card.js':'team-employee-screenshot-card.js','/team-office-mode.css':'team-office-mode.css','/team-office-assistant.js':'team-office-assistant.js','/team-office-assistant-avatar.js':'team-office-assistant-avatar.js','/team-office-mode.js':'team-office-mode.js','/team-office-state.js':'team-office-state.js','/team-office-scene.js':'team-office-scene.js','/':'team.html','/team.css':'team.css','/team-console-density.css':'team-console-density.css','/team-owner-inbox.js':'team-owner-inbox.js','/team.js':'team.js','/team-mobile-controls.css':'team-mobile-controls.css','/team-personnel-card.js':'team-personnel-card.js','/team-voice-dictation.js':'team-voice-dictation.js','/team-native-attachment-send.js':'team-native-attachment-send.js','/team-local-attachment-drafts.js':'team-local-attachment-drafts.js','/team-chat-input.js':'team-chat-input.js','/team-chat-availability.js':'team-chat-availability.js','/team-execution-settings.js':'team-execution-settings.js','/team-permission-settings.js':'team-permission-settings.js','/team-skill-reader.js':'team-skill-reader.js','/team-succession.js':'team-succession.js','/team-secretary-ui.js':'team-secretary-ui.js','/team-role-skills-ui.js':'team-role-skills-ui.js','/team-provider-settings.js':'team-provider-settings.js','/autonomous':'team-autonomous.html','/team-autonomous.js':'team-autonomous.js','/team-module-icons.js':'team-module-icons.js','/team-session.js':'team-session.js','/team-chat-registry-ui.js':'team-chat-registry-ui.js','/team-service-health-ui.js':'team-service-health-ui.js','/team-office-health.js':'team-office-health.js','/team-resource-picker.js':'team-resource-picker.js','/team-project-code.js':'team-project-code.js','/team-project-setup-ui.js':'team-project-setup-ui.js','/team-plan-review-ui.js':'team-plan-review-ui.js','/team-plan-execution-ui.js':'team-plan-execution-ui.js','/team-delivery-ui.js':'team-delivery-ui.js','/team-plan-room-ui.js':'team-plan-room-ui.js','/team-plan-invitation-ui.js':'team-plan-invitation-ui.js','/team-lead-draft-ui.js':'team-lead-draft-ui.js','/team-lead-finalization-ui.js':'team-lead-finalization-ui.js','/team-enrollment-status-ui.js':'team-enrollment-status-ui.js','/team-work-chat-files.js':'team-work-chat-files.js','/team-chat-markdown.js':'team-chat-markdown.js','/team-drive-references.js':'team-drive-references.js','/team-behavior-ui.js':'team-behavior-ui.js','/team-behavior.css':'team-behavior.css'}:chat?{'/':'workbench.html','/answer.js':'answer.js','/marked.js':'marked.js','/workbench.js':'workbench.js','/workbench.css':'workbench.css'}:ASSETS;
 if(team){assets['/team-provider-host-metrics-ui.js']='team-provider-host-metrics-ui.js';assets['/team-ceo-workbench-ui.js']='team-ceo-workbench-ui.js';assets['/team-ceo-workbench.css']='team-ceo-workbench.css';assets['/team-chat-recovery-ui.js']='team-chat-recovery-ui.js';assets['/team-chat-handoff-ui.js']='team-chat-handoff-ui.js';assets['/team-chat-handoff-signoff-ui.js']='team-chat-handoff-signoff-ui.js';}
 if(tailnetAccess&&(!team||typeof teamOperator!=='function'))throw Error('team_tailnet_operator_required');
 const remote=tailnetAccess?createTeamTailnetAccess(tailnetAccess):null;
 const awsTimer=awsScheduling?startAwsRefresh():null;
 let origin='http://127.0.0.1:'+port;
 const server=createServer(async(req,res)=>{
  const common={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
   'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:"+(chat?' https://tse1-mm.cn.bing.net https://tse2-mm.cn.bing.net https://tse3-mm.cn.bing.net https://tse4-mm.cn.bing.net':'')+"; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
  const reply=(code,data,headers={})=>{res.writeHead(code,{...common,'content-type':'application/json; charset=utf-8',...headers});res.end(typeof data==='string'?data:JSON.stringify(data));};
  try{
   origin=remote?.origin??'http://127.0.0.1:'+(server.address()?.port??port);
   if(remote&&!remote.allows(req))return reply(403,{state:'blocked',reason:'tailnet_owner_required'});
   if(!remote&&req.headers.host!==new URL(origin).host)return reply(403,{state:'blocked',reason:'loopback_host_required'});
   const url=new URL(req.url,origin),path=url.pathname;
   if(team&&teamOperatorOnly&&path==='/'&&(req.method==='GET'||req.method==='HEAD')){
    res.writeHead(302,{...common,location:'/autonomous'});return res.end();
   }
   if(req.method==='GET'&&Object.hasOwn(assets,path)){
    let body=await readFile(fileURLToPath(new URL('./web/'+assets[path],import.meta.url)),'utf8');
    if(path==='/'||path==='/servers'||path==='/team'||path==='/autonomous')body=body.replace('{{CONSOLE_TOKEN}}',token);
    const preview=team&&path==='/autonomous'?{'content-security-policy':common['content-security-policy'].replace("img-src 'self' data:","img-src 'self' data: blob:")+'; media-src blob:; frame-src https://drive.google.com https://docs.google.com','permissions-policy':'microphone=(self), on-device-speech-recognition=(self)'}:{};
    return reply(200,body,{'content-type':TYPES[assets[path].split('.').at(-1)],...preview});
   }
   if(!path.startsWith('/api/'))return reply(404,{state:'not_found'});
   if(!equal(req.headers['x-console-token'],token)||req.headers.origin&&req.headers.origin!==origin)return reply(403,{state:'blocked',reason:'local_session_required'});
   if(req.method!=='GET'&&req.headers.origin!==origin)return reply(403,{state:'blocked',reason:'same_origin_required'});
   if(team){
    if(path==='/api/team/owner-dm-attachments'&&req.method==='POST'){
     if(typeof teamOwnerAttachmentOperator!=='function')return reply(404,{state:'not_found'});
     if(req.headers['content-type']?.split(';')[0]!=='application/json')throw Error('json_required');
     if(url.search)throw Error('invalid_operator_action');
     const input=await ownerAttachmentBody(req);
     return reply(200,await teamOwnerAttachmentOperator({...input,action:'sendOwnerWorkChatAttachments'}));
    }
    if(path==='/api/team/operator'&&req.method==='POST'){
     if(typeof teamOperator!=='function')return reply(503,{state:'blocked',reason:'team_operator_unavailable'});
     if(req.headers['content-type']?.split(';')[0]!=='application/json')throw Error('json_required');
     const input=await jsonBody(req,65536);
     if(input.action==='sendOwnerWorkChatAttachments')return reply(404,{state:'not_found'});
     return reply(200,await teamOperator(input));
    }
    if(path==='/api/team'&&req.method==='POST'&&!remote&&!teamOperatorOnly){
     if(req.headers['content-type']?.split(';')[0]!=='application/json')throw Error('json_required')
     const body=await jsonBody(req,4096)
     const {pilot,pilotTeam}=await import('./team.mjs')
     return reply(200,await pilotTeam({...body,project_key:pilot},true))
    }
    return reply(404,{});
   }
   if(chat){
    if(path!=='/api/chat'||req.method!=='POST')return reply(404,{});
    return reply(200,await chat(await jsonBody(req,16384)));
   }
   if(req.method==='GET'&&path==='/api/aws')return reply(200,await awsInventory());
   if(req.method==='POST'&&path==='/api/aws/refresh')return reply(200,await awsInventory({refresh:true}));
   if(req.method==='POST'&&path==='/api/aws/schedule')return reply(200,await saveAwsSchedule(await jsonBody(req)));
   if(req.method==='GET'&&path==='/api/servers')return reply(200,await inventoryTool('openclaw_servers',{}));
   if(req.method==='POST'&&['/api/servers/register','/api/servers/inspect'].includes(path)){
    if(req.headers['content-type']?.split(';')[0]!=='application/json')throw Error('json_required');
    return reply(200,await inventoryTool(path.endsWith('/register')?'openclaw_server_register':'openclaw_server_inspect',await jsonBody(req)));
   }
   if(req.method==='GET'&&path==='/api/snapshot')return reply(200,service.snapshot??await service.refresh());
   if(req.method==='GET'&&path==='/api/events'){
    res.writeHead(200,{...common,'content-type':'text/event-stream','connection':'keep-alive','x-accel-buffering':'no'});
    const send=s=>{if(!res.destroyed){if(res.writableLength>2*1024*1024){res.end();return;}res.write('data: '+JSON.stringify(s)+'\n\n');}};
    send(service.snapshot);service.listeners.add(send);const keep=setInterval(()=>res.write(': heartbeat\n\n'),15000);
    req.on('close',()=>{clearInterval(keep);service.listeners.delete(send);});return;
   }
   if(req.method==='GET'&&path==='/api/report'){
    if([...url.searchParams.keys()].some(k=>!['project','operationId','artifact','offset'].includes(k)))throw Error('invalid_report_request');
    return reply(200,await report({project:url.searchParams.get('project'),operationId:url.searchParams.get('operationId'),artifact:url.searchParams.get('artifact')??'execution_log',offset:Number(url.searchParams.get('offset')??0)}));
   }
   if(req.method==='GET'&&path==='/api/project/history'){
    if([...url.searchParams.keys()].some(k=>!['project','offset'].includes(k)))throw Error('invalid_history_request');
    return reply(200,await history({project:url.searchParams.get('project'),offset:Number(url.searchParams.get('offset')??0)}));
   }
   if(req.method==='POST'&&path==='/api/project/remove'){
    if(req.headers['content-type']?.split(';')[0]!=='application/json')throw Error('json_required');
    const result=await remove(await jsonBody(req));await service.refresh();return reply(200,result);
   }
   if(req.method==='POST'&&path==='/api/project/archive'){
    if(req.headers['content-type']?.split(';')[0]!=='application/json')throw Error('json_required');
    const result=await archive(await jsonBody(req));
    service.diagnostics.record('execution_history_archived',{source:'console',state:result.state});
    await service.refresh();return reply(200,result);
   }
   if(req.method==='GET'&&path==='/api/export'){
    await service.diagnostics.flush();
    return reply(200,{schemaVersion:1,exportedAt:new Date().toISOString(),snapshot:service.snapshot,events:service.diagnostics.rows},
     {'content-disposition':'attachment; filename="openclaw-console-diagnostics.json"'});
   }
   if(req.method==='POST'&&path.startsWith('/api/control/')){
    if(req.headers['content-type']?.split(';')[0]!=='application/json')throw Error('json_required');
    const body=await jsonBody(req);let result;await service.refresh();
    if(path==='/api/control/start'){
     if(Object.keys(body).some(k=>k!=='runtimeKey'))throw Error('invalid_start_input');
     result=await service.controller.start(body.runtimeKey,service.snapshot?.tunnel??{});
    }else if(path==='/api/control/restart'){
     if(Object.keys(body).some(k=>k!=='runtimeKey'))throw Error('invalid_start_input');
     result=await service.controller.restart(body.runtimeKey,service.snapshot?.tunnel??{});
    }else if(path==='/api/control/stop'){
     if(Object.keys(body).length)throw Error('invalid_stop_input');
     result=await service.controller.stop(service.snapshot?.tunnel??{});
    }else if(path==='/api/control/forget-key'){service.controller.forgetKey();result={state:'forgotten'};}
    else return reply(404,{state:'not_found'});
    await service.refresh();return reply(200,result);
   }
   if(req.method==='POST'&&path==='/api/log-level'){
    const body=await jsonBody(req);if(!['info','warn'].includes(body.level)||Object.keys(body).length!==1)throw Error('invalid_log_level');
    const url=service.snapshot?.tunnel?.url;if(!url)throw Error('tunnel_not_running');
    const r=await boundedFetch(url+'/api/log-level',{method:'PUT',body:{level:body.level}});if(!r.ok)throw Error('log_level_update_failed');
    service.diagnostics.record('log_level_changed',{state:body.level,source:'console'});return reply(200,{state:'updated',level:body.level});
   }
   if(req.method==='POST'&&path==='/api/frontend-error'){
    const body=await jsonBody(req);service.diagnostics.record('frontend_error',{source:'frontend',level:'error',message:typeof body.message==='string'?body.message:'frontend_failure'});return reply(200,{state:'recorded'});
   }
   return reply(404,{state:'not_found'});
  }catch(e){
   const reason=/^[a-z_]{1,80}$/.test(e.message)?e.message:'console_operation_failed';
   service.diagnostics.record('console_request_failed',{level:'warn',reason,source:'console'});return reply(reason==='request_too_large'?413:400,{state:'blocked',reason});
  }
 });
 server.on('close',()=>clearInterval(awsTimer));
 server.requestTimeout=10000;server.headersTimeout=10000;
 return {server,get origin(){return 'http://127.0.0.1:'+(server.address()?.port??port);},token};
}
