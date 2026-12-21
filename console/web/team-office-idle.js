const cycle=10000;
const hash=id=>Array.from(String(id??'')).reduce((h,c)=>((h*31+c.charCodeAt(0))>>>0),7);
export const idleLabels={rest:'休息',look:'发呆',stroll:'散步',play:'玩耍'};
export function idleOfficePose(member,now,{x,y,width,enabled=true}={}){
 if(!enabled||member?.state!=='idle'||member.inConversation||!Number.isFinite(now))return null;
 const h=hash(member.id),t=((Math.max(0,now)+h%cycle)%cycle),side=h%2?1:-1;
 const span=Math.max(8,Math.min(32,(width-64)*0.28));
 if(t<2000)return {mood:'rest',x,y,face:0};
 if(t<4100)return {mood:'look',x,y,face:0};
 if(t<6700)return {mood:'stroll',x:x+side*span,y:y+12,face:side};
 if(t<8800)return {mood:'play',x:x+side*span,y:y+12,face:0};
 return {mood:'stroll',x,y,face:-side};
}
