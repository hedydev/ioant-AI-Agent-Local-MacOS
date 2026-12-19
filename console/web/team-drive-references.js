const maxReferences=5;
const linkToken=/https:\/\/[^\s<>"'\x60，。！？；、）】」]+/gu;
const fileId='([A-Za-z0-9_-]{10,150})';
const driveFile=new RegExp('^/file/d/'+fileId+'(?:/(?:view|edit|preview))?/?$');
const driveFolder=new RegExp('^/drive/folders/'+fileId+'/?$');
const docsFile=new RegExp('^/(document|spreadsheets|presentation)/d/'+fileId+'(?:/(?:view|edit|preview))?/?$');

function googleReference(url){
 let u;
 try{u=new URL(url);}catch{return null;}
 if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
 let match,kind='file',id,canonical;
 if(u.hostname==='drive.google.com'){
  if(match=u.pathname.match(driveFile)){id=match[1];canonical='https://drive.google.com/file/d/'+id+'/view';}
  else if(match=u.pathname.match(driveFolder)){kind='folder';id=match[1];canonical='https://drive.google.com/drive/folders/'+id;}
  else return null;
 }else if(u.hostname==='docs.google.com'&&(match=u.pathname.match(docsFile))){
  [,kind,id]=match;canonical='https://docs.google.com/'+kind+'/d/'+id+'/edit';
 }else return null;
 const key=u.searchParams.get('resourcekey');
 if(key&&/^[A-Za-z0-9_-]{1,200}$/.test(key))canonical+='?resourcekey='+key;
 return {kind,id,url:canonical};
}

export function splitDriveReferences(body){
 const references=[];
 const urls=new Set();
 const text=String(body??'').replace(linkToken,(token,offset,input)=>{
  // Do not turn a URL embedded inside another URL or email into a card.
  if(offset>0&&!/[\s([{<（【「：:，、]/u.test(input[offset-1]))return token;
  const url=token.replace(/[.,;!?()[\]{}]+$/u,'');
  const reference=googleReference(url);
  if(!reference)return token;
  if(!urls.has(reference.url)){
   if(references.length>=maxReferences)return token;
   urls.add(reference.url);
   references.push(reference);
  }
  return token.slice(url.length);
 }).trim();
 return {text,references};
}
