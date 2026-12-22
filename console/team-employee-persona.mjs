// The employee authors display-only metadata. These fields never grant capabilities.
const traits=new Set(['curious','calm','outgoing','focused','playful','thoughtful']);
const hobbies=new Set(['coffee','reading','music','plants','snacks','walking']);
const genders=new Set(['female','male','nonbinary','unspecified']);
const keys=['gender','hobbies','name','personality'];
export function normalizeEmployeePersona(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!==keys.join(','))return null;
 const {name,gender,personality,hobbies:pastimes}=value;
 if(typeof name!=='string'||name.length>96||!genders.has(gender)||!traits.has(personality)||!Array.isArray(pastimes)||pastimes.length<1||pastimes.length>3||
    new Set(pastimes).size!==pastimes.length||pastimes.some(x=>!hobbies.has(x)))return null;
 const safe=name.normalize('NFKC').trim();
 if(!/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .·'’_-]{0,23}$/u.test(safe))return null;
 return {name:safe,gender,personality,hobbies:[...pastimes]};
}
export function parseEmployeePersonaReply(raw,marker){
 if(typeof raw!=='string'||typeof marker!=='string'||raw.length>1400)return null;
 let s=raw.trim();
 const escaped=s.match(/^<escape>\s*([\s\S]*?)\s*<\/escape>$/);
 if(escaped)s=escaped[1].trim();
 const end=s.indexOf('\n');
 if(end<0||s.slice(0,end).trimEnd()!==marker)return null;
 const line=s.slice(end+1).trim();
 if(!line.startsWith('PERSONA ')||line.length>719)return null;
 try{return normalizeEmployeePersona(JSON.parse(line.slice(8)));}catch{return null;}
}
export function optionalPersonaAck(raw,marker){
 if(typeof raw!=='string'||raw.length>1400)return false;
 let s=raw.trim();
 const escaped=s.match(/^<escape>\s*([\s\S]*?)\s*<\/escape>$/);
 if(escaped)s=escaped[1].trim();
 // The one-time receipt is the first line. Anything after that is only an
 // optional display profile, parsed separately against an allowlist schema.
 // No malformed or extra text is persisted or treated as an instruction.
 const i=s.indexOf('\n');
 return i>=0&&s.slice(0,i).replace(/\r$/,'')===marker;
}
export function employeePersonaPrompt(){
 return 'Optional avatar profile: invent your own short fictional nickname, gender expression, one personality and one to three hobbies. This is only for a visual avatar, not your job, identity or permissions. After the exact receipt marker, on one separate line, return PERSONA followed by compact JSON with exactly name,gender,personality,hobbies. gender must be female, male, nonbinary or unspecified; personality must be curious, calm, outgoing, focused, playful or thoughtful; hobbies are one to three distinct values from coffee, reading, music, plants, snacks, walking. The nickname must be 1 to 24 characters and contain only letters, numbers and simple spacing or punctuation. No Markdown, instructions, links, titles or extra fields. You can reply with the receipt marker alone. ';
}
