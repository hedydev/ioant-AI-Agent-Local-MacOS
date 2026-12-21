const SONGS=[
 {id:'sun',title:'窗边晨光',bpm:84,chords:[[48,60,64,67],[45,60,64,69],[41,57,60,64],[43,59,62,67]],pattern:[1,3,2,3,1,2,3,2],warm:.16},
 {id:'tea',title:'午后茶歇',bpm:103,chords:[[53,60,64,69],[55,62,65,71],[52,59,62,67],[57,60,64,67]],pattern:[2,1,3,2,1,3,2,1],warm:.29},
 {id:'lamp',title:'台灯下',bpm:66,chords:[[45,57,60,64],[41,57,60,64],[48,55,60,64],[43,55,59,62]],pattern:[1,2,3,2,1,3,2,3],warm:.10},
 {id:'cat',title:'猫的散步',bpm:120,chords:[[50,57,62,66],[47,59,62,66],[43,55,59,62],[45,57,61,64]],pattern:[3,1,2,3,2,1,3,2],warm:.34},
];
const hz=n=>440*2**((n-69)/12);
export function makeOfficeTrack(id){
 const s=SONGS.find(x=>x.id===id);if(!s)throw Error('unknown_office_track');
 const rate=16000,beat=60/s.bpm,bars=8,span=4*beat*bars,n=Math.ceil(rate*span),pcm=new Float32Array(n);
 function tone(start,length,note,gain,warm){
  const hz0=hz(note),at=Math.floor(start*rate),size=Math.min(n-at,Math.floor(length*rate));
  for(let j=0;j<size;j++){const t=j/rate,env=Math.min(1,t/.024)*Math.min(1,(length-t)/.19)*Math.exp(-t*1.32),w=2*Math.PI*t*hz0;pcm[at+j]+=gain*env*(Math.sin(w)+warm*Math.sin(2*w)*Math.exp(-t*2));}
 }
 for(let b=0;b<bars;b++){
  const chord=s.chords[b%4],start=b*4*beat;tone(start,beat*1.75,chord[0],.16,.10);tone(start+beat*2,beat*1.7,chord[0]+(b%2===0?7:12),.105,.08);
  for(const note of chord.slice(1))tone(start+beat*.04,beat*3.74,note,.038,.07);
  for(let k=0;k<8;k++){const n0=chord[s.pattern[(b%2===0?k:k+2)%8]];tone(start+k*beat*.5,beat*(k%2?.66:.91),n0+12+(b===6&&k%4===3?12:0),k%2?.064:.10,s.warm);}
 }
 const data=new ArrayBuffer(44+n*2),v=new DataView(data),str=(p,t)=>{for(let i=0;i<t.length;i++)v.setUint8(p+i,t.charCodeAt(i));};
 str(0,'RIFF');v.setUint32(4,data.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*2,true);
 for(let i=0;i<n;i++){const edge=Math.min(1,i/(rate*.09),(n-1-i)/(rate*.16));v.setInt16(44+i*2,Math.round(Math.tanh(pcm[i])*edge*30000),true);}
 return new Blob([data],{type:'audio/wav'});
}
export function bindOfficeStereo({dialog,trigger,doc=document}){
 const root=dialog.querySelector('[data-office-stereo-content]');if(!root)throw Error('office_stereo_content_missing');
 let list=SONGS.map(s=>({...s,local:false})),selected=list[0].id,serial=0,source=null,attempt=0,playing=false,shuffle=false,repeat=false;
 const media=doc.createElement('audio');media.preload='none';media.volume=.38;media.hidden=true;
 const builtin=new Map();
 const node=(tag,text,cls)=>{const el=doc.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el;};
 const button=(text,action)=>{const n=node('button',text);n.type='button';n.addEventListener('click',action);return n;};
 const status=node('p','当前未播放','muted');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const shelf=node('ul',null,'office-stereo-tracks');shelf.setAttribute('aria-label','音乐列表');
 const strip=node('div',null,'office-stereo-controls');
 const files=node('input');files.type='file';files.multiple=true;files.accept='audio/*,.mp3,.m4a,.wav,.flac,.opus,.ogg,.aac,.aiff';files.hidden=true;
 const playButton=button('播放',()=>void play()),stopButton=button('停止',()=>stop()),nextButton=button('下一首',()=>next(playing));
 const shuffleButton=button('随机播放',()=>{shuffle=!shuffle;sync();}),repeatButton=button('单曲循环',()=>{repeat=!repeat;sync();});
 const cd=button('💿 添加本地音乐',()=>files.click());
 strip.append(playButton,stopButton,nextButton,shuffleButton,repeatButton,cd);
 let buttons=new Map();
 function sync(){
  playButton.disabled=playing;stopButton.disabled=!source;shuffleButton.setAttribute('aria-pressed',String(shuffle));repeatButton.setAttribute('aria-pressed',String(repeat));media.loop=repeat;
  for(const [id,n] of buttons)n.setAttribute('aria-pressed',String(id===selected));
 }
 function rowUI(focus){
  buttons=new Map();shelf.replaceChildren(...list.map(row=>{
   const li=node('li');const pick=button(row.title,()=>select(row.id));buttons.set(row.id,pick);li.append(pick);
   if(row.local){const del=button('移除',()=>remove(row.id));del.setAttribute('aria-label','从播放列表移除 '+row.title);li.append(del);}
   return li;
  }));sync();if(focus)buttons.get(focus)?.focus();
 }
 function release(){
  attempt++;playing=false;const old=source;source=null;media.pause();media.removeAttribute('src');media.load();if(old)URL.revokeObjectURL(old);
 }
 function stop({silent=false}={}){release();if(!silent)status.textContent='已停止';sync();}
 async function play(){
  const row=list.find(x=>x.id===selected);if(!row||playing)return;stop({silent:true});
  try{
   let blob=row.file;
   if(!blob){if(!builtin.has(row.id))builtin.set(row.id,makeOfficeTrack(row.id));blob=builtin.get(row.id);}
   source=URL.createObjectURL(blob);media.src=source;media.loop=repeat;const stamp=++attempt;
   playing=true;status.textContent='正在载入：'+row.title;sync();
   try{await media.play();if(stamp===attempt)status.textContent='正在播放：'+row.title;}catch{if(stamp===attempt){stop({silent:true});status.textContent='无法播放，请检查音频格式或重试。';}}
  }catch{stop({silent:true});status.textContent='无法准备这首音乐。';}
 }
 function select(id,auto=playing){if(!list.some(x=>x.id===id))return;if(id===selected&&playing)return;stop({silent:true});selected=id;status.textContent='已选择：'+list.find(x=>x.id===id).title;sync();if(auto)void play();}
 function next(auto){const at=Math.max(0,list.findIndex(x=>x.id===selected));const choices=list.filter(x=>x.id!==selected);const id=shuffle&&choices.length?choices[Math.floor(Math.random()*choices.length)].id:list[(at+1)%list.length].id;select(id,auto);}
 function remove(id){const row=list.find(x=>x.id===id);if(!row?.local)return;const current=id===selected,auto=current&&playing;if(current)stop({silent:true});list=list.filter(x=>x.id!==id);if(current)selected=list[0].id;status.textContent='已从播放列表移除，不会删除磁盘文件。';rowUI(current?selected:null);if(auto)void play();}
 files.addEventListener('change',()=>{
  let added=0;for(const f of Array.from(files.files??[])){
   if((f.type.startsWith('audio/')||/\.(?:mp3|m4a|wav|flac|opus|ogg|aac|aiff?)$/i.test(f.name))&&list.length<68){list.push({id:'local-'+(++serial),title:f.name,local:true,file:f});added++;}
  }
  files.value='';rowUI();status.textContent=added?'已添加 '+added+' 首本地音乐。文件不会上传。':'没有可添加的音频文件。';
 });
 media.addEventListener('ended',()=>{if(source&&!repeat)next(true);});
 media.addEventListener('error',()=>{if(source&&media.error){stop({silent:true});status.textContent='无法播放这首音乐。';}});
 root.replaceChildren(strip,status,shelf,files,media);rowUI();
 const open=()=>{if(!dialog.open)dialog.showModal();};const close=()=>{if(dialog.open)dialog.close();};
 trigger?.addEventListener('click',open);return {open,stop,close};
}
