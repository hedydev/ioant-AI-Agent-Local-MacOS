import {createHash,randomInt} from 'node:crypto';
import {deflateSync} from 'node:zlib';

const pattern=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
const segments={a:[8,5,36,7],b:[42,8,7,29],c:[42,39,7,29],d:[8,65,36,7],
 e:[4,39,7,29],f:[4,8,7,29],g:[8,35,36,7]};
function crc32(b){
 let crc=0xffffffff;
 for(const byte of b){crc^=byte;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 return (crc^0xffffffff)>>>0;
}
function chunk(type,payload){
 const body=Buffer.concat([Buffer.from(type,'ascii'),payload]),o=Buffer.alloc(8+body.length);
 o.writeUInt32BE(payload.length);body.copy(o,4);o.writeUInt32BE(crc32(body),o.length-4);return o;
}
const sha=b=>createHash('sha256').update(b).digest('hex');

// Visible-only synthetic challenge for isolated QA. No code in file name,
// metadata, prompt, receipt, or logs. Never send this PNG outside test fixtures.
export function createEmployeeScreenshotFixture({nextDigit=()=>randomInt(2,10)}={}){
 const digits=Array.from({length:8},()=>nextDigit());
 if(digits.some(x=>!Number.isInteger(x)||x<2||x>9))throw Error('qa_image_digit_invalid');
 const answer=digits.join(''), width=520,height=142,pixels=Buffer.alloc((width*3+1)*height);
 function rect(x,y,w,h,r,g,b){
  for(let row=y;row<y+h;row++)for(let col=x;col<x+w;col++){
   const i=row*(width*3+1)+col*3+1;pixels[i]=r;pixels[i+1]=g;pixels[i+2]=b;
  }
 }
 rect(0,0,width,height,241,246,250);rect(13,17,494,108,255,255,255);
 digits.forEach((v,i)=>{
  for(const k of pattern[v]){const [x,y,w,h]=segments[k];rect(23+i*60+x,33+y,w,h,21,44,70);}
 });
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width);ihdr.writeUInt32BE(height,4);ihdr[8]=8;ihdr[9]=2;
 const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
 return {
  attachment:{name:'qa-screenshot.png',mime:'image/png',size:png.length,sha256:sha(png)},
  bytes:png,syntheticAnswerDigest:sha(answer)
 };
}
export function screenshotChallengePrompt(scope){
 if(!/^[a-f0-9-]{36}$/.test(scope?.requestId??'')||!(/^[a-f0-9]{40}$/.test(scope?.commit??''))||
    !(/^[A-Za-z0-9_-]{1,128}$/.test(scope?.taskId??'')))throw Error('qa_image_prompt_scope_invalid');
 const header={schema:1,requestId:scope.requestId,taskId:scope.taskId,commit:scope.commit};
 return 'Read the eight blue digits visibly displayed in the attached synthetic QA screenshot. Do not use tools, guess or do other work. Return exactly one JSON object with these fixed fields '+JSON.stringify(header)+
 ' and kind equal to synthetic_read plus answer containing the eight digits. If you cannot see the image return the fixed fields and kind unavailable, without answer.';
}
