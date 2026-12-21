const connect=document.querySelector('#connect'),feedback=document.querySelector('#feedback');
async function openConsole(){
 if(connect.disabled)return;
 connect.disabled=true;feedback.textContent='正在连接本机服务…';
 try{await window.__TAURI__.core.invoke('connect_console');}
 catch(error){feedback.textContent=typeof error==='string'?error:'无法连接，请检查本机服务。';connect.textContent='重试连接';connect.disabled=false;}
}
connect.addEventListener('click',openConsole);
void openConsole();
