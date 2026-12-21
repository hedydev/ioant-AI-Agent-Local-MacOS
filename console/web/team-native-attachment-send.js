const formats=new Map([['image/png',/\.png$/i],['image/jpeg',/\.jpe?g$/i],['application/pdf',/\.pdf$/i],['text/plain',/\.txt$/i]]);
const maxFile=1024*1024;
export function nativeAttachmentEligible(rows){
 return Array.isArray(rows)&&rows.length>0&&rows.length<=2&&rows.every(r=>Number.isInteger(r.file?.size)&&r.file.size>0&&r.file.size<=maxFile&&
  formats.get(r.file?.type)?.test(r.file?.name??''));
}
export function sameDraftFiles(a,b){return a.length===b.length&&a.every((r,i)=>r.id===b[i]?.id&&r.file===b[i]?.file);}
export function nativeAttachmentReady(board,member){
 const ready=member&&board?.ownerDmAttachmentReady?.[member.id];
 return ready?.enabled===true&&ready.generation===member.generation;
}
export async function encodeNativeAttachments(rows){
 if(!nativeAttachmentEligible(rows))throw Error('attachment_type_or_size');
 return Promise.all(rows.map(async r=>{
  const f=r.file,bytes=new Uint8Array(await f.arrayBuffer());
  if(bytes.length!==f.size)throw Error('attachment_size_changed');
  let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {name:f.name.normalize('NFC'),mime:f.type,size:f.size,dataBase64:btoa(binary)};
 }));
}
