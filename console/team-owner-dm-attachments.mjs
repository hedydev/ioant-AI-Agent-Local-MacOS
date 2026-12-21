import {createHash} from 'node:crypto';

const maxFile=1024*1024;
export const OWNER_DM_ATTACHMENTS_BODY_LIMIT=3*1024*1024;
const ext=new Map([['image/png',/\.png$/i],['image/jpeg',/\.jpe?g$/i],['application/pdf',/\.pdf$/i],['text/plain',/\.txt$/i]]);
const bad=()=>new Error('owner_chat_invalid_attachments');
const sha=b=>createHash('sha256').update(b).digest('hex');

function signature(buf,mime){
 if(mime==='image/png')return buf.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'));
 if(mime==='image/jpeg')return buf.subarray(0,3).equals(Buffer.from('ffd8ff','hex'));
 if(mime==='application/pdf')return buf.subarray(0,5).toString('ascii')==='%PDF-';
 if(buf.includes(0))return false;
 try{new TextDecoder('utf-8',{fatal:true}).decode(buf);return true;}catch{return false;}
}
export function parseOwnerDmAttachments(items){
 if(!Array.isArray(items)||!items.length||items.length>2)throw bad();
 const names=new Set();
 const wire=items.map(item=>{
  if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).sort().join(',')!=='dataBase64,mime,name,size')throw bad();
  const {name,mime,size,dataBase64}=item;
  if(typeof name!=='string'||name.normalize('NFC')!==name||name!==name.trim()||Buffer.byteLength(name)>120||
   /[\\/\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(name)||/\p{Cs}/u.test(name)||
   !ext.has(mime)||!ext.get(mime).test(name)||names.has(name.toLowerCase())||
   !Number.isSafeInteger(size)||size<1||size>maxFile||typeof dataBase64!=='string'||
   dataBase64.length!==Math.ceil(size/3)*4||!/^[A-Za-z0-9+/]*={0,2}$/.test(dataBase64))throw bad();
  const buf=Buffer.from(dataBase64,'base64');
  if(buf.length!==size||buf.toString('base64')!==dataBase64||!signature(buf,mime))throw bad();
  names.add(name.toLowerCase());
  return {name,mime,size,dataBase64,sha256:sha(buf)};
 });
 return {
  wire:wire.map(({name,mime,size,dataBase64})=>({name,mime,size,dataBase64})),
  manifest:wire.map(({name,mime,size,sha256})=>({name,mime,size,sha256}))
 };
}
export function exactOwnerDmAttachmentReceipt(job,manifest){
 const actual=job?.attachmentsAccepted;
 return job?.attachmentsVerified===true&&job.attachmentCount===manifest.length&&
  Array.isArray(actual)&&actual.length===manifest.length&&manifest.every((v,i)=>
    ['name','mime','size','sha256'].every(k=>v[k]===actual[i]?.[k]));
}
