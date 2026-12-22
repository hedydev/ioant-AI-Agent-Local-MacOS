import {constants as fsConstants,closeSync,fstatSync,openSync,readSync} from 'node:fs';
import {createProviderNodeDirectory,validateNodeCatalog} from './team-provider-node-directory.mjs';

function privateText(path,max){
 if(typeof path!=='string'||!path.startsWith('/'))throw Error('provider_catalog_private_path_required');
 const fd=openSync(path,fsConstants.O_RDONLY|fsConstants.O_NOFOLLOW|fsConstants.O_NONBLOCK);
 try{
  const stat=fstatSync(fd);
  if(!stat.isFile()||(stat.mode&0o077)!==0||stat.uid!==process.getuid()||stat.size<1||stat.size>max)throw Error('provider_catalog_private_file_required');
  const bytes=Buffer.alloc(max+1);let used=0;
  while(used<bytes.length){const count=readSync(fd,bytes,used,bytes.length-used,null);if(!count)break;used+=count;}
  if(used>max)throw Error('provider_catalog_too_large');
  return bytes.subarray(0,used).toString('utf8');
 }finally{closeSync(fd);}
}

export function loadProviderNodeDirectory(path,options={}){
 if(!path)return null;
 try{
  return createProviderNodeDirectory({catalog:JSON.parse(privateText(path,180000)),readToken:file=>privateText(file,4096).trim(),...options});
 }catch{
  return Object.freeze({
   snapshot:async()=>({state:'configuration_error',readOnly:true,checkedAt:Date.now(),nodes:[]}),
   projectBindings:async projectKey=>({projectKey,readOnly:true,bindings:[],checkedAt:Date.now()})
  });
 }
}


export function resolveDefaultProviderToken({catalogPath,nodeId,baseUrl}){
 const {nodes}=validateNodeCatalog(JSON.parse(privateText(catalogPath,180000)));
 const node=nodes.get(nodeId),url=new URL(baseUrl);
 if(!node||url.href!==('http://127.0.0.1:'+node.port+'/'))throw Error('default_provider_node_endpoint_mismatch');
 return privateText(node.tokenFile,4096).trim();
}
