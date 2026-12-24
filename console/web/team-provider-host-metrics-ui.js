const n=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const pct=v=>n(v)&&v<=100;
const gib=v=>n(v)?(v/1073741824).toFixed(1)+' GiB':'--';
const rate=v=>pct(v)?Math.round(v*10)/10+'%':'--';
const timestamp=v=>Number.isSafeInteger(v)&&v>0?new Date(v).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'}):null;
export function hostMetricView(row,{stale=false}={}){
 const v=row?.metrics,available=!stale&&row?.state==='ok'&&v&&pct(v.cpuPercent)&&pct(v.diskPercent)&&n(v.memoryUsedBytes)&&n(v.memoryTotalBytes)&&v.memoryTotalBytes>0&&v.memoryUsedBytes<=v.memoryTotalBytes&&n(v.diskTotalBytes)&&v.diskTotalBytes>0&&n(v.diskUsedBytes)&&n(v.diskAvailableBytes);
 const items=available?[
  {label:'CPU',value:rate(v.cpuPercent),percent:v.cpuPercent,detail:'实时利用率'},
  {label:'内存',value:rate(v.memoryUsedBytes/v.memoryTotalBytes*100),percent:v.memoryUsedBytes/v.memoryTotalBytes*100,detail:gib(v.memoryUsedBytes)+' / '+gib(v.memoryTotalBytes)},
  {label:'磁盘',value:rate(v.diskPercent),percent:v.diskPercent,detail:gib(v.diskAvailableBytes)+' 可用 / '+gib(v.diskTotalBytes)}
 ]:['CPU','内存','磁盘'].map(label=>({label,value:'--',percent:null,detail:'暂无有效数据'}));
 const observed=timestamp(row?.observedAt),checked=timestamp(row?.checkedAt);
 return {label:typeof row?.label==='string'?row.label:'电脑',status:available?'最新采样':!stale&&row?.state==='unavailable'?'暂不可达':'数据过期 / 未核实',tone:available?'success':'neutral',items,stamp:available&&observed?'更新时间 '+observed:observed?'上次成功 '+observed:checked?'最近尝试 '+checked:'尚未成功采样'};
}
export function renderProviderHostMetrics(root,rows,{stale=false}={}){
 const list=root.querySelector('#providerHostMetricsList'),summary=root.querySelector('#providerHostMetricsSummary');if(!list||!summary)return;
 const data=Array.isArray(rows)?rows.slice(0,8):[];
 summary.textContent=data.length?data.length+' 台物理电脑 · 独立于 Profile 数量':'尚无资源采样记录';
 const doc=list.ownerDocument;
 const el=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 list.replaceChildren(...data.map(row=>{
  const v=hostMetricView(row,{stale}),card=el('section',undefined,'host-metrics-card'),head=el('div',undefined,'host-metrics-head'),status=el('span',v.status,'host-metrics-status');
  status.dataset.tone=v.tone;head.append(el('strong',v.label),status);card.append(head,el('small',v.stamp,'muted host-metrics-time'));
  for(const m of v.items){
   const wrap=el('div',undefined,'host-metrics-item'),line=el('div',undefined,'host-metrics-line');line.append(el('span',m.label),el('strong',m.value));wrap.append(line);
   if(m.percent!==null){const p=el('progress');p.max=100;p.value=m.percent;p.setAttribute('aria-label',v.label+' '+m.label+' '+m.value);p.dataset.level=m.percent>=95?'danger':m.percent>=85?'warning':'normal';wrap.append(p);}
   wrap.append(el('small',m.detail,'muted'));card.append(wrap);
  }
  return card;
 }));
}
