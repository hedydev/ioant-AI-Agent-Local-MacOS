// Presentation-safe text envelope shared by browser and server. This only
// parses content; it cannot establish sender identity, receipt or permission.
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export function readProposalEnvelope(raw,{correlation=null,maxBody=16000}={}){
 if(typeof raw!=='string'||raw.length>20000||raw.includes('\0'))return null;
 let plain=raw.trim().replace(/^<escape>\s*([\s\S]*?)\s*<\/escape>$/,'$1').trim();
 let value;
 const header=plain.match(/^BR-PROPOSAL ([a-f0-9-]{36}) (proposal|clarification)\r?\n(?:\r?\n)?([\s\S]+)$/);
 if(header)value={operationId:header[1],kind:header[2],text:header[3]};
 else{
  plain=plain.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1').trim();
  try{value=JSON.parse(plain);}catch{return null;}
 }
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!=='kind,operationId,text'||
 !uuid.test(value.operationId||'')||(correlation!==null&&value.operationId!==correlation)||!['proposal','clarification'].includes(value.kind)||
 typeof value.text!=='string'||!value.text.trim()||value.text.length>maxBody||value.text.includes('\0'))return null;
 return {operationId:value.operationId,kind:value.kind,text:value.text.trim()};
}
