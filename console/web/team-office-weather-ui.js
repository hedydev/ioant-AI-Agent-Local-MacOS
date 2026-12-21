// Procedural night weather. No network requests or autoplay.
export function bindOfficeWeather({root,doc=document}){
 const stage=root.querySelector('.office-stage'),button=root.querySelector('#officeWeatherSound');
 if(!stage||!button)return {frame:()=>false,stop(){},dispose(){}};
 const canvas=doc.createElement('canvas');canvas.className='office-weather-canvas';canvas.setAttribute('aria-hidden','true');
 Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'1'});
 stage.append(canvas);const ctx=canvas.getContext('2d');
 const win=doc.defaultView??globalThis,Audio=win.AudioContext??win.webkitAudioContext;
 let context=null,loop=null,noises=null,enabled=false,night=false,mode='',after=0,thunderAt=Infinity,glowAt=-Infinity,ticket=0;
 let seed=77291;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const drops=Array.from({length:148},()=>[random(),random(),.21+random()*.34,5+random()*13,.14+random()*.30]);
 function label(){button.hidden=!night;button.disabled=!Audio;button.setAttribute('aria-pressed',String(enabled));
  const text=enabled?'关闭雨声和雷声':'开启雨声和雷声';button.setAttribute('aria-label',text);button.title=text;}
 function quiet(){ticket++;enabled=false;try{loop?.stop();}catch{}loop=null;noises=null;
  const was=context;context=null;try{void was?.close().catch(()=>{});}catch{}label();}
 function noiseBuffers(a){
  const rate=a.sampleRate,rain=a.createBuffer(1,rate*3,rate),rumble=a.createBuffer(1,rate*4,rate);
  const r=rain.getChannelData(0),t=rumble.getChannelData(0);let last=0;
  for(let i=0;i<r.length;i++)r[i]=random()*2-1;
  for(let i=0;i<t.length;i++){last=(last+.034*(random()*2-1))/1.035;t[i]=last*2.4;}
  return {rain,rumble};
 }
 button.addEventListener('click',toggle);
 async function toggle(){
  if(!night||!Audio||doc.hidden)return;
  if(enabled||context){quiet();return;}
  const n=++ticket;
  try{
   const a=context=new Audio();await a.resume();
   if(ticket!==n||context!==a||doc.hidden||!night)return;
   noises=noiseBuffers(a);const source=a.createBufferSource(),filter=a.createBiquadFilter(),smooth=a.createGain();
   source.buffer=noises.rain;source.loop=true;filter.type='lowpass';filter.frequency.value=1380;
   smooth.gain.value=0;smooth.gain.linearRampToValueAtTime(.075,a.currentTime+.9);
   source.connect(filter).connect(smooth).connect(a.destination);source.start();loop=source;enabled=true;label();
  }catch{if(ticket===n)quiet();}
 }
 function distantThunder(){
  const a=context;if(!enabled||!a||!noises||a.state!=='running')return;
  const source=a.createBufferSource(),tone=a.createBiquadFilter(),volume=a.createGain(),t=a.currentTime;
  source.buffer=noises.rumble;tone.type='lowpass';tone.frequency.value=155;
  volume.gain.setValueAtTime(.0001,t);volume.gain.exponentialRampToValueAtTime(.27,t+.65);
  volume.gain.exponentialRampToValueAtTime(.0001,t+3.85);
  source.connect(tone).connect(volume).connect(a.destination);source.start();
 }
 function stop(){night=false;mode='';thunderAt=Infinity;after=0;glowAt=-Infinity;
  delete root.dataset.officeWeather;canvas.hidden=true;quiet();}
 function visibility(){if(doc.hidden)stop();}
 doc.addEventListener('visibilitychange',visibility);canvas.hidden=true;label();
 return {
  visual(){return night&&ctx&&canvas.width>0&&canvas.height>0?canvas:null;},
  frame({theme,now=0,fixed=false}={}){
   if(theme!=='dark'||doc.hidden){if(night)stop();return false;}
   if(!night){night=true;canvas.hidden=false;label();}
   if(!mode||now>=after){mode=random()<.25?'thunder':'rain';after=now+53000+random()*46000;
    thunderAt=mode==='thunder'?now+8000+random()*19000:Infinity;root.dataset.officeWeather=mode;}
   if(now>=thunderAt){glowAt=now;thunderAt=now+24000+random()*26000;distantThunder();}
   if(ctx){
    const w=stage.clientWidth,h=stage.clientHeight,d=Math.min(1.35,win.devicePixelRatio||1);
    if(w&&h){
     const pw=Math.round(w*d),ph=Math.round(h*d);if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
     ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
     // This texture is composited behind the room or clipped to window glass.
     for(const [x,y,s,l,opacity] of drops){
      const v=(y+(fixed?0:now/1000*s))%1,px=w*(x-.075*v),py=h*v;
      ctx.strokeStyle='rgba(161,208,249,'+opacity+')';ctx.lineWidth=px%3>2?1.35:.85;
      ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px-l*.37,py+l);ctx.stroke();
     }
     // One low-contrast, gradually ramped sky glow, not a flash.
     const phase=(now-glowAt)/2300;
     if(!fixed&&phase>=0&&phase<=1){const a=.065*Math.sin(Math.PI*phase);
      const g=ctx.createLinearGradient(0,0,0,h*.48);g.addColorStop(0,'rgba(157,187,232,'+a+')');g.addColorStop(1,'rgba(157,187,232,0)');
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h*.48);
     }
    }
   }
   return !fixed||enabled;
  },stop,
  dispose(){stop();doc.removeEventListener('visibilitychange',visibility);button.removeEventListener('click',toggle);canvas.remove();}
 };
}
