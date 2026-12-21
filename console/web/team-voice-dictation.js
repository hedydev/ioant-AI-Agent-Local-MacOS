export const speechErrorText={
 'language-not-supported':'浏览器的本地中文听写包不可用。若下方有下载按钮，请先下载；否则可用系统听写。',
 'not-allowed':'麦克风权限未允许。可点「检查麦克风」，或在浏览器网站设置中允许麦克风后再试。',
 'service-not-allowed':'浏览器未允许本地听写服务。可检查语言包，或使用系统听写。',
 'audio-capture':'未找到可用的麦克风，或麦克风被另一个应用占用。',
 'no-speech':'没有听到语音，可以再试一次。',
 network:'本地听写引擎未能启动，系统没有切换到在线识别。',
 aborted:'听写已取消。'
};

export function bindLocalDictation({voice,install,check,help,setIcon,scopeKey,onText,env=window,lang='zh-CN'}){
 let active=null,generation=0,timer=null,preparing=false;
 const speechType=()=>env.SpeechRecognition??env.webkitSpeechRecognition;
 const settings={langs:[lang],processLocally:true};
 const live=(version,scope)=>generation===version&&scopeKey()===scope;
 function reset(){
  clearTimeout(timer);timer=null;active=null;preparing=false;setIcon(false);
  voice.disabled=false;
 }
 function report(text,{allowCheck=false,allowInstall=false}={}){
  help.textContent=text;check.hidden=!allowCheck;install.hidden=!allowInstall;
 }
 function fail(error,Recognition){
  reset();
  const text=speechErrorText[error]??'本地听写启动失败。可检查麦克风，或改用系统听写。';
  report(text,{allowCheck:['not-allowed','audio-capture','service-not-allowed'].includes(error)||!Object.hasOwn(speechErrorText,error),
   allowInstall:['language-not-supported','service-not-allowed'].includes(error)&&typeof Recognition?.install==='function'});
 }
 voice.onclick=async()=>{
  if(active){try{active.stop();}catch{stop();}return;}
  if(preparing)return;
  const scope=scopeKey();if(!scope)return;
  const version=++generation;
  if(env.isSecureContext===false){
   report('当前网页不是安全来源，浏览器不允许使用麦克风。请用 Mac 本机入口或已验证的 HTTPS 地址。');return;
  }
  const Recognition=speechType();
  if(!Recognition){report('此浏览器不支持本地听写。可以在输入框使用系统键盘的听写。');return;}
  let speech;
  try{speech=new Recognition();}catch{fail('unavailable',Recognition);return;}
  if(!('processLocally' in speech)){report('这个浏览器没有提供本地听写。可在输入框使用系统键盘的听写。');return;}
  preparing=true;voice.disabled=true;
  if(typeof Recognition.available==='function'){
   report('正在检查本地中文听写包…');
   let availability;
   try{availability=await Recognition.available(settings);}catch{
    if(live(version,scope))fail('service-not-allowed',Recognition);
    return;
   }
   if(!live(version,scope))return;
   if(availability==='downloadable'||availability==='downloading'){
    reset();report(availability==='downloading'?'浏览器正在下载中文听写包，安装完成后再点麦克风。':'先准备浏览器的本地中文听写包，再使用麦克风。',
     {allowInstall:availability==='downloadable'&&typeof Recognition.install==='function'});
    return;
   }
   if(availability==='unavailable'){reset();report('这个浏览器目前不支持本地中文听写。可使用系统键盘上的听写。');return;}
  }
  if(!live(version,scope))return;
  speech.processLocally=true;speech.lang=lang;speech.interimResults=false;
  speech.onstart=()=>{
   if(active!==speech||!live(version,scope))return;
   clearTimeout(timer);timer=null;setIcon(true);report('正在听写，不会自动发送。');
  };
  speech.onresult=event=>{
   if(active!==speech||!live(version,scope))return;
   const text=Array.from(event.results??[]).filter(r=>r.isFinal).map(r=>r[0]?.transcript?.trim()).filter(Boolean).join(' ');
   if(text)report(onText(text)?'文字已加入草稿，请核对后发送。':'草稿已达字数上限。');
  };
  speech.onerror=event=>{if(active===speech&&live(version,scope))fail(event.error,Recognition);};
  speech.onend=()=>{
   if(active!==speech||!live(version,scope))return;
   if(help.textContent==='正在听写，不会自动发送。'||help.textContent==='等待麦克风权限或浏览器开始听写…')report('听写已结束。');
   reset();
  };
  active=speech;preparing=false;voice.disabled=false;setIcon(true);
  report('等待麦克风权限或浏览器开始听写…',{allowCheck:true});
  timer=setTimeout(()=>{
   if(active!==speech)return;reset();try{speech.abort();}catch{}
   report('浏览器还没开始听写。若没弹出权限请求，可点「检查麦克风」。',{allowCheck:true});
  },15000);
  try{speech.start();}catch(error){fail(error?.name==='NotAllowedError'?'not-allowed':'unavailable',Recognition);}
 };
 install.onclick=async()=>{
  const Recognition=speechType(),scope=scopeKey(),version=++generation;
  if(!scope||typeof Recognition?.install!=='function')return;
  preparing=true;voice.disabled=true;install.hidden=true;
  report('正在准备本地中文听写包；这一步不会打开麦克风。');
  try{
   const installed=await Recognition.install(settings);
   if(live(version,scope))report(installed?'语言包已准备好。请再点麦克风开始听写。':'语言包没准备好。可以再试，或使用系统听写。',{allowInstall:!installed});
  }catch{if(live(version,scope))report('浏览器无法下载中文听写包。可使用系统键盘听写。');}
  finally{if(live(version,scope))reset();}
 };
 check.onclick=async()=>{
  const scope=scopeKey();if(!scope)return;
  // Stop any pending recognition first. The permission probe never records or transmits audio.
  stop();const version=generation;
  if(!env.navigator?.mediaDevices?.getUserMedia){
   report('浏览器没有提供麦克风访问。请用本机入口或 HTTPS，并检查系统权限。');return;
  }
  report('等待浏览器的麦克风权限请求…');
  try{
   const stream=await env.navigator.mediaDevices.getUserMedia({audio:true,video:false});
   for(const track of stream.getTracks())track.stop();
   if(live(version,scope))report('麦克风可以访问。请再点麦克风开始听写；检查未录音。');
  }catch(error){
   if(!live(version,scope))return;
   report(error?.name==='NotAllowedError'?'麦克风被拒绝。如果没弹窗，请在地址栏的网站权限中允许麦克风，并检查 macOS「隐私与安全性 → 麦克风」。':'浏览器未检测到可用麦克风，请检查系统的声音输入。',{allowCheck:true});
  }
 };
 function stop(){
  generation++;const speech=active;reset();
  if(speech)try{speech.abort();}catch{}
  report('');
 }
 return {stop};
}
