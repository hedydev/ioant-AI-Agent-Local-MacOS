const connect=document.querySelector('#connect'),feedback=document.querySelector('#feedback');
const endpoint=document.querySelector('#endpoint');
const invoke=(...args)=>window.__TAURI__.core.invoke(...args);
async function openConsole(){
 if(connect.disabled)return;
 connect.disabled=true;feedback.textContent='正在连接…';
 try{if(endpoint.value)try{localStorage.setItem('black-relay-tailnet',endpoint.value);}catch{} await invoke('connect_console',{host:endpoint.value||null});}
 catch(error){feedback.textContent=typeof error==='string'?error:'无法连接，请检查服务。';connect.textContent='重试连接';connect.disabled=false;}
}
connect.addEventListener('click',openConsole);
endpoint.addEventListener('keydown',event=>{if(event.key==='Enter')void openConsole();});
async function init(){
 try{
  if(await invoke('client_platform')==='ios'){
   document.querySelector('#endpoint-row').hidden=false; connect.textContent='连接 AI Team';
   try{endpoint.value=localStorage.getItem('black-relay-tailnet')||'';}catch{}
  }else await openConsole();
 }catch{feedback.textContent='无法初始化连接。';}
}
void init();
