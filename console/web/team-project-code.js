const shortCodePattern=/^[A-Z][A-Z0-9]{1,7}$/;
const reserved=new Set(['LAB']);
export const validProjectShortCode=value=>typeof value==='string'&&shortCodePattern.test(value)&&!reserved.has(value);
export function suggestProjectShortCode(label,taken=[]){
 const raw=String(label??'').normalize('NFKC').trim();
 if(!raw)return '';
 const words=raw.replace(/([A-Z])([A-Z][a-z])/g,'$1 $2').replace(/([a-z0-9])([A-Z])/g,'$1 $2').match(/[A-Za-z][A-Za-z0-9]*/g)??[];
 let stem=words.length>1?words.map(w=>w[0]).join('').slice(0,8).toUpperCase():words[0]?.slice(0,3).toUpperCase();
 if(!stem){
  let sum=0;for(const ch of raw)sum=(Math.imul(sum,31)+ch.codePointAt(0))>>>0;
  stem='P'+sum.toString(36).toUpperCase().slice(-5);
 }
 if(stem.length<2)stem+='1';
 const used=new Set(taken);
 if(validProjectShortCode(stem)&&!used.has(stem))return stem;
 for(let n=2;n<=999;n++){
  const suffix=String(n),next=stem.slice(0,8-suffix.length)+suffix;
  if(validProjectShortCode(next)&&!used.has(next))return next;
 }
 return '';
}
