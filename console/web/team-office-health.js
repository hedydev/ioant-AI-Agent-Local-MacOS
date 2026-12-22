const palette={success:'#72d4a2',danger:'#ff8d88',warning:'#dfc083',neutral:'#a9b8c2'};
export function officeHealthRows(rows){
 return (Array.isArray(rows)?rows:[]).filter(x=>x.id!=='black-relay').slice(0,4).map(x=>({...x,tone:palette[x.tone]?x.tone:'neutral'}));
}
export function officeHealthTone(rows){
 if(rows.some(x=>x.tone==='danger'))return 'danger';
 return rows.length>0&&rows.every(x=>x.tone==='success')?'success':'neutral';
}
export function paintOfficeHealthBoard(c,x,y,w,h,rows,now=0,fixed=false){
 c.save();c.translate(x,y);c.scale(w/420,h/225);
 c.fillStyle='#916b4b';c.fillRect(0,0,420,225);c.fillStyle='#152c32';c.fillRect(8,8,404,209);
 c.fillStyle='#e6ece4';c.font='700 22px system-ui';c.fillText('服务状态',20,41);
 const tone=officeHealthTone(rows),signal=palette[tone],wave=(fixed||tone==='neutral') ? .5 : (1+Math.sin(now/720))/2;
 c.strokeStyle=signal;c.lineWidth=4;c.globalAlpha=.72+.20*wave;c.beginPath();
 const jump=tone==='success'?9+9*wave:tone==='danger'?13+6*wave:0;
 for(const [i,[xx,yy]] of [[290,31],[312,31],[320,31-jump],[330,31+jump/2],[343,31],[396,31]].entries())i?c.lineTo(xx,yy):c.moveTo(xx,yy);
 c.stroke();c.globalAlpha=1;
 const show=rows.length?rows:[{name:'服务',status:'尚未核验',tone:'neutral'}];
 for(const [i,r] of show.entries()){
  const yy=77+i*38;colorDot(c,21,yy-5,palette[r.tone]);c.fillStyle='#e5ede8';c.font='600 19px system-ui';c.fillText(r.name,36,yy,190);
  c.textAlign='right';c.fillStyle=palette[r.tone];c.fillText(r.status,395,yy,140);c.textAlign='left';
 }
 c.restore();
}
function colorDot(c,x,y,color){c.fillStyle=color;c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.fill();}
