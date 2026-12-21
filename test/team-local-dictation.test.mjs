import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindLocalDictation} from '../console/web/team-voice-dictation.js';

function fixture(env,lang){
 const voice={disabled:false},install={hidden:true},check={hidden:true},help={textContent:''};
 let icon=false,output=[],scope='project:employee';
 const ctl=bindLocalDictation({voice,install,check,help,scopeKey:()=>scope,setIcon:value=>{icon=value},
  onText:text=>{output.push(text);return true;},env,lang});
 return {...ctl,voice,install,check,help,icon:()=>icon,output,change:()=>{scope='other';ctl.stop();}};
}

test('missing local pack never starts the microphone and only installs on explicit click',async()=>{
 let starts=0,downloads=0,available='downloadable';
 class Speech{
  processLocally=false;
  static async available(opts){assert.deepEqual(opts,{langs:['zh-CN'],processLocally:true});return available;}
  static async install(){downloads++;available='available';return true;}
  start(){starts++;assert.equal(this.processLocally,true);this.onstart();}
  stop(){this.onend();}
  abort(){}
 }
 const f=fixture({SpeechRecognition:Speech,isSecureContext:true});
 await f.voice.onclick();
 assert.equal(starts,0);assert.equal(downloads,0);assert.equal(f.install.hidden,false);
 await f.install.onclick();assert.equal(downloads,1);assert.equal(starts,0);
 await f.voice.onclick();assert.equal(starts,1);assert.equal(f.icon(),true);
 await f.voice.onclick();assert.equal(f.icon(),false);
});

test('runtime error resets the stop icon and explicit accessibility probe releases microphone',async()=>{
 let calls=0,stops=0;
 class Speech{
  processLocally=false;
  start(){this.onerror({error:'not-allowed'});}
  abort(){}
 }
 const f=fixture({SpeechRecognition:Speech,isSecureContext:true,navigator:{mediaDevices:{async getUserMedia(opts){
  calls++;assert.deepEqual(opts,{audio:true,video:false});return {getTracks:()=>[{stop:()=>stops++}]};
 }}}});
 await f.voice.onclick();
 assert.equal(f.icon(),false);assert.equal(calls,0);assert.equal(f.check.hidden,false);
 await f.check.onclick();
 assert.equal(calls,1);assert.equal(stops,1);assert.match(f.help.textContent,/麦克风可以访问/);
});

test('late responses from a different project never write or start the mic',async()=>{
 let done;
 class Speech{processLocally=false;static available(){return new Promise(r=>{done=r});}start(){assert.fail('stale recognition started');}}
 const f=fixture({SpeechRecognition:Speech,isSecureContext:true});
 const waiting=f.voice.onclick();f.change();done('available');await waiting;
 assert.deepEqual(f.output,[]);assert.equal(f.icon(),false);
});

test('insecure or unsupported browsers use explanatory fallback without starting capture',async()=>{
 const f=fixture({isSecureContext:false});
 await f.voice.onclick();assert.match(f.help.textContent,/不是安全来源/);
 const g=fixture({isSecureContext:true});
 await g.voice.onclick();assert.match(g.help.textContent,/系统键盘/);
});
