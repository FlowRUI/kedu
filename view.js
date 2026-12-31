'use strict';
const $=id=>document.getElementById(id);
const fmt=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const n=x=>x==null?'—':fmt.format(x);
const clock=new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const time=t=>clock.format(t),stamp=t=>day(t).slice(5).replace('-','/')+' '+time(t);
const md=ds=>ds.slice(5).replace('-','/');
const percent=v=>v==null?'—':n(100*v)+'%';
const rest=s=>n(100-s.used)+'%';
const compact=v=>v>=1e8?n(v/1e8)+' 亿':v>=1e4?n(v/1e4)+' 万':n(v);
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const source={codex:'Codex',antigravity:'Antigravity',claude:'Claude Code',claude_code:'Claude Code'};
const names={week:'AI 工作周报',quota:'周额度明细',inspect:'时段核查'};
const tab=()=>Object.hasOwn(names,location.hash.slice(1))?location.hash.slice(1):'week';
let data,selected=6,heatMode='events',metric='drop',busy=false;
function navigate(){
  const k=tab();
  for(const t of Object.keys(names))$(t).hidden=!data||k!==t;
  $('heading').textContent=names[k];
  for(const a of document.querySelectorAll('nav a')){
    if(a.hash==='#'+k)a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  if(data&&k==='week')draw();
  if(data&&k==='inspect'&&$('checkForm').hidden){
    if(preset==='custom'&&fromTime>=data.start)inspect();
    else initPeriod(preset==='custom'?'1':preset);
  }
}
window.addEventListener('hashchange',()=>{navigate();window.scrollTo(0,0)});
function modal(title,body){
 $('title').textContent=title;$('details').innerHTML=body;
 $('modal').showModal();$('modal').scrollTop=0;
}

$('shareInstall').onclick=()=>{
 modal('分享刻度',`<p class="inviteText">把下面这句话发给另一台电脑上的 Codex，就能请它下载安装并创建桌面图标。</p>
 <div class="invite" id="invite">请按 https://github.com/FlowRUI/kedu 的 README 在本机安装「刻度」，创建桌面图标并打开周报。</div>
 <div class="inviteActions"><button class="action" id="copyInvite">复制安装指令</button><a class="link" href="https://github.com/FlowRUI/kedu/releases/latest" target="_blank" rel="noopener noreferrer">手动下载 ↗</a></div>
 <p class="small" id="inviteHint" role="status">装好后双击桌面「刻度」，或在系统应用里搜索「刻度」。每台电脑只读取自己的记录。</p>`);
 $('copyInvite').onclick=async()=>{
   try{
     await navigator.clipboard.writeText($('invite').textContent);
     $('copyInvite').textContent='已复制';
   }catch{
     const range=document.createRange();range.selectNodeContents($('invite'));
     const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
     $('inviteHint').textContent='已选中安装指令，请按 ⌘C 或 Ctrl+C 复制。';
   }
 };
};
$('stopApp').onclick=()=>{
 modal('退出刻度',`<p class="inviteText">关闭本机服务后，可以随时从桌面图标重新打开。</p><button class="action" id="confirmStop">停止本机服务</button>`);
 $('confirmStop').onclick=async()=>{
   try{
     const r=await fetch('/api/stop',{method:'POST',headers:{'X-Kedu':'local'}});
     if(!r.ok)throw Error();
     clearInterval(timer);
     $('refresh').disabled=true;$('stopApp').hidden=true;
     $('status').textContent='服务已停止';
     $('details').innerHTML='<p class="inviteText">已停止。关闭此页即可。</p>';
   }catch{$('confirmStop').textContent='未能停止，点此重试'}
 };
};
let timer;
const cnDate=t=>(new Date(t).getMonth()+1)+'月'+new Date(t).getDate()+'日';
const colors={drop:'#007aff',score:'#ff2d55',volume:'#9052ea'};
function meter(){
 const {latest:q,days,total,windows}=data,today=days[6].pulse;
 const last=windows.at(-1),samples=q?.[2]?last?.points||[]:[];
 const remaining=q?Math.max(0,100-q[1]):null;
 const expiry=q?.[2]?cnDate(q[2]*1000)+' '+time(q[2]*1000):'';
 const quotaSeries=samples.filter((v,i)=>i===samples.length-1||i%Math.ceil(samples.length/36)===0).map(p=>100-p.used);
 const scoreSeries=days.map(d=>d.pulse?.score),volumes=days.map(d=>d.total);
 const [volume,unit='']=compact(total.total).split(' ');
 const cards=[
   ['drop','周额度剩余','M13.5 1 4 14h7l-1 9L20 9h-7.5z',n(remaining),'%',expiry?expiry+(q[2]*1000>data.until?' 重置':' 已重置'):'暂无重置时间',quotaSeries,'额度明细'],
   ['score','今日工作强度','M12 21C10 19 2 14 2 8a5.4 5.4 0 0 1 10-3 5.4 5.4 0 0 1 10 3c0 6-8 11-10 13Z',n(today?.score),'分',today?.badge||'暂无强度记录',scoreSeries,'工作强度趋势'],
   ['volume','七天 Token','M2 7l10-5 10 5-10 5z M2 12l2-1 8 4 8-4 2 1-10 5z M2 17l2-1 8 4 8-4 2 1-10 5z',volume,unit,n(total.count)+' 次请求',volumes,'Token 趋势']
 ];
 $('numbers').innerHTML=cards.map(([key,label,icon,value,unit,caption,series,action])=>{
   let spark='';
   if(series.length>1&&series.every(v=>v!=null)){
     const lo=Math.min(...series),span=Math.max(...series)-lo||1;
     const xy=series.map((v,i)=>[3+i*106/(series.length-1),45-37*(v-lo)/span]);
     const path=xy.map(([x,y],i)=>i?'L'+x+' '+y:'M'+x+' '+y).join('');
     spark=`<svg class="spark" viewBox="0 0 112 54" aria-hidden="true"><defs><linearGradient id="mini${key}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".18"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="${path}V54H3Z" fill="url(#mini${key})"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="109" cy="${xy.at(-1)[1]}" r="3" fill="currentColor"/></svg>`;
   }
   return `<button class="paper stat" id="${key==='drop'?'meter':'stat-'+key}" style="--accent:${colors[key]}" title="查看${action}"><span class="statLabel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}"/></svg>${label}<i aria-hidden="true"></i></span><span class="statBody"><strong>${value}<small>${unit}</small></strong>${spark}</span><span class="caption">${safe(caption)}</span></button>`;
 }).join('');
 $('meter').onclick=()=>location.hash='quota';
 for(const key of ['score','volume'])$('stat-'+key).onclick=()=>{metric=key;draw();$('chart').scrollIntoView({block:'nearest'})};
}
function draw(){
 const box=$('chart');if(!data||box.clientWidth<100)return;
 const w=box.clientWidth,small=w<440,days=data.days;
 if(!data.latest&&metric==='drop')metric='volume';
 $('drop').disabled=!data.latest;
 for(const key of Object.keys(colors))$(key).setAttribute('aria-pressed',metric===key);
 const quota=metric==='drop',score=metric==='score',tint=colors[metric];
 const values=days.map(d=>quota?d.drop:score?d.pulse?.score:d.total);
 const peak=Math.max(1,...values.map(v=>v||0));
 const unit=quota?'个百分点':score?'分':peak>=1e8?'亿 Token':peak>=1e4?'万 Token':'Token';
 const scale=metric!=='volume'?1:peak>=1e8?1e8:peak>=1e4?1e4:1;
 const step=score?Math.max(...days.map(d=>d.pulse?.max||100))/4:Math.max(1,Math.ceil(peak/scale/(quota?15:3)))*(quota?5:1);
 const ticks=score?4:3;
 const d=days[selected],v=values[selected],date=selected===6?'今天':cnDate(d.date+'T00:00:00');
 const sub=quota?d.readings:score?d.pulse?.badge||'暂无记录':n(d.count)+' 次请求';
 $('selectedReading').innerHTML=`<b>${v==null?'—':n(v/scale)}</b><span>${unit}</span><small>${date} · ${safe(sub)}</small>`;
 const h=164,top=14,bottom=151,gap=(w-28)/7,x=i=>(i+.5)*gap,y=v=>bottom-v/scale/(ticks*step)*(bottom-top);
 let svg=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${$(metric).textContent}，单位${unit}"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="${tint}" stop-opacity=".15"/><stop offset="1" stop-color="${tint}" stop-opacity=".005"/></linearGradient></defs>`;
 for(let j=0;j<=ticks;j++){
   const yy=y(j*step*scale);
   svg+=`<path d="M0 ${yy}H${w-28}" stroke="#e5e5ea" stroke-dasharray="${j?'3 3':'0'}"/><text x="${w-2}" y="${yy+4}" text-anchor="end">${n(j*step)}</text>`;
 }
 if(v!=null)svg+=`<path d="M${x(selected)} ${top}V${bottom}" stroke="#c7c7cc" stroke-width="1"/>`;
 let path='',dots='',start=0;
 values.forEach((v,i)=>{
   if(v==null){
     dots+=`<text x="${x(i)}" y="${bottom-9}" text-anchor="middle">—</text>`;
     return;
   }
   if(!path)start=x(i);
   path+=(path?'L':'M')+x(i)+' '+y(v);
   if(values[i+1]==null){
     svg+=`<path d="${path} V${bottom} H${start}Z" fill="url(#fade)"/><path d="${path}" fill="none" stroke="${tint}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
     path='';
   }
   dots+=`<circle cx="${x(i)}" cy="${y(v)}" r="${i===selected?5.8:3.8}" fill="white" stroke="${tint}" stroke-width="${i===selected?3.2:2.2}"/>`;
 });
 box.innerHTML=svg+dots+'</svg><div class="days">'+days.map((d,i)=>`<button data-date="${i}" style="--accent:${tint}" aria-label="${d.date}，${values[i]==null?'无可比记录':n(values[i]/scale)+unit}" aria-pressed="${i===selected}"><span>${values[i]==null?'无可比记录':n(values[i]/scale)+' '+unit}</span><b>${i===6?'今天':small?md(d.date).slice(3)+'日':md(d.date)}</b></button>`).join('')+'</div>';
}
for(const key of Object.keys(colors))$(key).onclick=()=>{metric=key;draw()};

function heat(){
 const isActivity=heatMode==='events',series=data.days.map(d=>isActivity?d.pulse?.hourly||Array(24).fill(0):d.byHour);
 const labels=Array.from({length:24},(_,i)=>i%4?'':pad(i));
 const peak=Math.max(1,...series.flat());
 const palette=isActivity?['#f2f2f7','#ffdae3','#ffb2c5','#ff809e','#ff416f','#db154e']:['#f2f2f7','#e8dafa','#d0b3fb','#b589f7','#9658f5','#7734cc'];
 $('events').setAttribute('aria-pressed',isActivity);
 $('tokens').setAttribute('aria-pressed',!isActivity);
 const rows=series.map((values,i)=>{
  const total=values.reduce((s,v)=>s+v,0);
  return `<button class="heatRow ${selected===i?'active':''}" data-date="${i}" aria-pressed="${i===selected}" aria-label="${data.days[i].date}，${compact(total)} ${isActivity?'次活动':'Token'}"><span>${i===6?'今天':md(data.days[i].date)}</span>${values.map((v,j)=>{
   const future=i===6&&j>new Date(data.until).getHours();
   const level=v?Math.max(1,Math.ceil(5*Math.sqrt(v/peak))):0;
   return `<i aria-hidden="true" data-hour="${j}" class="${future?'future':''}" style="${future?'':'background:'+palette[level]}"></i>`;
  }).join('')}<span>${compact(total)}</span></button>`;
 });
 $('heat').innerHTML=`<div class="heatRow axis"><span></span>${labels.map(v=>'<span>'+v+'</span>').join('')}<span>合计</span></div>`+rows.join('');
 const cells=series[selected],big=Math.max(...cells),at=cells.indexOf(big);
 const defaultText=big?`${md(data.days[selected].date)} 最活跃时段为 ${pad(at)}:00–${pad(at+1)}:00，${isActivity?n(big)+' 次 AI 活动':compact(big)+' Token'}。`:'这一天没有可用的活动记录。';
 $('heatText').textContent=defaultText;
 $('heat').onpointerover=e=>{
   const h=e.target.dataset.hour;
   if(h==null)return;
   const i=+e.target.parentElement.dataset.date;
   $('heatText').textContent=`${md(data.days[i].date)}　${pad(h)}:00–${pad(+h+1)}:00　${e.target.classList.contains('future')?'尚未到达':n(series[i][h])+(isActivity?' 次活动':' Token')}`;
 };
 $('heat').onpointerleave=()=>$('heatText').textContent=defaultText;
}
function dayView(){
 const d=data.days[selected],p=d.pulse,title=selected===6?'今天':md(d.date);
 $('strength').innerHTML=`<div class="row between"><h2>${selected===6?'今日有多忙':title+' 工作强度'}</h2><button class="link" id="rules">计分规则 ›</button></div>`+
  (p?`<div class="scoreTitle"><strong>${n(p.score)}</strong><small>/ ${n(p.max)}</small><span>${safe(p.badge)}</span></div>
  ${p.dims.map(v=>`<div class="dim" title="${n(v.score)} / ${n(v.weight)} 分"><span>${safe(v.label)}</span><div class="track"><i style="width:${100*Math.min(1,v.value/v.ref)}%"></i></div><span><b>${n(v.value)}</b> / ${n(v.ref)}${safe(v.unit)}</span></div>`).join('')}`:'<p>工作强度暂不可用。请确认 Python 3 可用，重新扫描。</p>');
 $('rules').onclick=explain;
 const tools=p?.tools.map(t=>safe(source[t.id]||t.id)+' '+compact(t.tokens)).join('，');
 $('dayInfo').innerHTML=`<div class="row between"><h2>${title}的用量拆分</h2><button id="detail" class="link">查看当天请求 ›</button></div>
 <div class="headline">${[['周额度剩余',d.readings],['Codex 请求',n(d.count)],['未缓存输入',compact(d.fresh)],['缓存输入',compact(d.cached)],['输出',compact(d.output)],['缓存命中率',percent(d.hit)]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join('')}</div>
 <p>${p?`工作强度包含 ${p.main} 个主会话、${p.sub} 个子代理，完成 ${p.done} 轮任务。${tools?'原看板机器用量为 '+tools+' Token。':''}`:''}</p>`;
 $('detail').onclick=()=>{const a=new Date(d.date+'T00:00:00'),end=new Date(a);end.setHours(23,59,59,999);definePeriod(+a,Math.min(+end,data.until));location.hash='inspect'};
 draw();heat();
}
$('week').addEventListener('click',e=>{
 const b=e.target.closest('[data-date]');if(!b)return;
 selected=+b.dataset.date;
 const inChart=!!b.closest('#chart');dayView();
 $(inChart?'chart':'heat').querySelector('[data-date="'+selected+'"]').focus({preventScroll:true});
});
$('events').onclick=()=>{heatMode='events';heat()};
$('tokens').onclick=()=>{heatMode='tokens';heat()};
new ResizeObserver(draw).observe($('chart'));
function explain(){
 modal('统计说明',`<h3>额度和用量</h3><p>首页三条小图从左到右显示最近一段周额度剩余、七天强度和七天 Token。趋势图的降幅以百分点计，使用同一天、同一段周额度的首尾快照，横线表示无法计算。按本机时间最近七个自然日，包含未结束的今天。按周额度的剩余读数展示。重置时间变化超过 3 秒、套餐标记改变或已用读数回退超过 1 个百分点即分段。段内按首尾净变化计算，微小回跳不累计。窗口间有空白时不补值。</p>
 <h3>Codex Token</h3><p>优先按响应记录去重，兼容旧版累计事件。输入已包含缓存，输出已包含推理。命中率为缓存输入占全部输入的比例。不能用 Token 数换算订阅余量。还可能有其他设备、云端用量或同步延迟。</p>
 <h3>今日有多忙</h3><p>沿用 AI Daily Pulse 的六维计分和本机权重，覆盖 Codex、Antigravity、Claude Code 的本机记录。各项按满格比例乘权重，封顶后相加取整。并行统计日活跃会话，交付统计完成轮次和新建文件，交互为模型与工具调用之和。分数不等于工时。</p>
 <h3>两组数字为什么不同</h3><p>工作强度中的机器量沿用原版按工具采集的 Token。上方 Codex 用量按新版响应记录计算。两者的来源和去重口径不同。工作节奏中的 AI 活动是原版逐小时事件数，非人工操作次数。</p>
 <h3>本机隐私</h3><p>此页只显示统计、时间和匿名序号，不显示提示词、项目名和路径。真实周报仍含个人使用习惯，请勿公开。${data?`读取 ${data.files} 份文件，失败 ${data.failed} 份，跳过 ${data.invalid} 条异常记录和 ${n(data.legacy)} 条新旧并存的旧版用量。`:''}</p>`);
}
$('help').onclick=$('about').onclick=explain;


// Draw at actual observation times. A break records missing data, not a zero balance.
function balancePlot(points,a,b){
 if(!points.length||a===b)return '<div class="noChart">缺少连续的周额度快照</div>';
 let lo=100,hi=0;
 for(const p of points){lo=Math.min(lo,100-p.used);hi=Math.max(hi,100-p.used)}
 const tick=[1,2,5,10,20,25].find(t=>Math.ceil(hi/t)-Math.floor(lo/t)<=4);
 const top=Math.min(100,Math.max(4*tick,Math.ceil(hi/tick)*tick));
 const x=t=>Math.round((t-a)/(b-a)*1000),y=p=>(top-100+p.used)*25/tick;
 let path='',fill='',gaps='',start=0;
 points.forEach((p,i)=>{
   const next=points[i+1];
   if(!path){start=x(p.t);path='M'+start+' '+y(p)}
   else if(p.used!==points[i-1].used)path+='H'+x(p.t)+'V'+y(p);
   if(!next||next.i!==p.i||next.t-p.t>3600000){
     path+='H'+x(p.t);
     fill+=`<path d="${path}V100H${start}Z" fill="url(#tint-${a}-${b})"/><path d="${path}" stroke="#087cff" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke" fill="none"/>`;
     if(next&&next.i===p.i)gaps+=`<path d="M${x(p.t)} ${y(p)}L${x(next.t)} ${y(next)}" vector-effect="non-scaling-stroke" stroke="#91bfff" stroke-width="1.6" stroke-dasharray="4 5"/>`;
     path='';
   }
 });
 const showDate=day(a)!==day(b);
 const marks=[0,.25,.5,.75,1].map(u=>{
   const t=a+(b-a)*u;
   return `<span style="left:${u*100}%">${showDate&&(!u||u===1)?stamp(t):time(t)}</span>`;
 }).join('');
 return `<div class="linePlot" aria-label="周额度剩余，由 ${rest(points[0])} 到 ${rest(points.at(-1))}" role="img">
 ${[0,1,2,3,4].map(i=>`<div class="gridline" style="top:${25*i}%"><span>${n(top-i*tick)}%</span></div>`).join('')}
 <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="tint-${a}-${b}" x2="0" y2="1"><stop stop-color="#0a84ff" stop-opacity=".19"/><stop offset="1" stop-color="#0a84ff" stop-opacity=".01"/></linearGradient></defs>${fill}${gaps}</svg>
 ${[points[0],points.at(-1)].map(p=>`<i style="left:${x(p.t)/10}%;top:${y(p)}%"></i>`).join('')}
 <div class="plotTimes">${marks}</div><output hidden></output></div>`;
}
function bindPlot(container,points,a,b){
 const plot=container.querySelector('.linePlot');if(!plot)return;
 const tip=plot.querySelector('output');
 plot.onpointermove=e=>{
  const rect=plot.getBoundingClientRect(),f=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width)),t=a+f*(b-a);
  const p=points.reduce((prev,v)=>Math.abs(v.t-t)<Math.abs(prev.t-t)?v:prev);
  tip.textContent=Math.abs(p.t-t)>Math.min(1800000,(b-a)/15)?stamp(t)+' · 无附近快照':stamp(p.t)+' · '+rest(p);
  tip.hidden=false;tip.style.left=Math.max(0,Math.min(rect.width-tip.offsetWidth,f*rect.width-tip.offsetWidth/2))+'px';
 };
 plot.onpointerleave=()=>tip.hidden=true;
}
const bolt='<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M13.5 1 4 14h7l-1 9L20 9h-7.5z"/></svg>';
let segmentStart=null,detailDay=6,compare='drop',hourly='total';
function quota(){
 const {latest,windows,days}=data;
 let index=windows.findIndex(w=>w.start===segmentStart);
 if(index<0)index=windows.length-1;
 const w=windows[index],last=index===windows.length-1;
 const reading=last?latest:w&&[w.end,w.last,w.reset,10080,w.plan];
 const balance=reading?Math.max(0,100-reading[1]):null;
 const reset=reading?.[2]*1000;
 const chosen=days[detailDay],label=detailDay===6?'今天':cnDate(chosen.date+'T00:00:00');
 const opts={drop:['额度','个百分点','#087cff'],total:['Token','Token','#9354eb'],count:['请求','次','#008c99'],score:['强度','分','#ff2d55']};
 const values=days.map(d=>compare==='score'?d.pulse?.score:d[compare]);
 const max=Math.max(0,...values.map(x=>x||0)),peakIndex=values.indexOf(max);
 const [,unit,tint]=opts[compare];
 const display=x=>compare==='total'?compact(x):n(x);
 const barText=x=>compare==='total'?x>=1e8?n(x/1e8)+'亿':x>=1e4?n(Math.round(x/1e4))+'万':n(x):n(x);
 const peak=peakIndex===6?'今天':peakIndex<0?'':cnDate(days[peakIndex].date+'T00:00:00');
 const compareText=max?peak+{drop:'的额度降幅最大',total:'的 Token 用量最高',count:'的请求最多',score:'的工作强度最高'}[compare]:'';
 const parts=[['缓存输入',chosen.cached,'#9956ee'],['未缓存输入',chosen.fresh,'#27b9dc'],['输出',chosen.output,'#ff9f0a']];
 const series=hourly==='total'?chosen.byHour:Array(24).fill(0);
 if(hourly==='count')for(const [t] of chosen.calls)series[new Date(t).getHours()]++;
 const big=Math.max(...series),at=series.indexOf(big),hourLabel=hourly==='total'?' Token':' 次请求';
 const extra=$('quota').querySelector('details')?.open;
 const ranges=windows.map((v,i)=>`<tr><td>${stamp(v.start)} – ${stamp(v.end)}</td><td>${safe(v.plan||'未标记')}</td><td>${n(100-v.first)}% → ${n(100-v.last)}%</td><td>${n(v.delta)}</td><td>${n(v.points.length)}</td><td>${stamp(v.reset*1000)}</td><td><button class="link" data-id="${i}" ${v.end===v.start?'disabled':''}>查看请求 ›</button></td></tr>`).join('');
 $('quota').innerHTML=`<div class="qTop">
 <section class="paper balance"><div class="row between"><h2 class="statLabel" style="--accent:var(--blue)">${bolt}${last?'最新周额度':'历史周额度'}</h2><span class="caption">${safe(reading?.[4]?.toUpperCase()||'Codex')}</span></div>
 <div class="ring"><svg aria-hidden="true" viewBox="0 0 180 180"><defs><linearGradient id="ringBlue" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#06c8f6"/><stop offset="1" stop-color="#006dff"/></linearGradient></defs><circle cx="90" cy="90" r="79" stroke="#e9f2ff"/>${balance?`<circle cx="90" cy="90" r="79" pathLength="100" stroke="url(#ringBlue)" transform="rotate(-90 90 90)" stroke-linecap="round" stroke-dasharray="${balance} 100"/>`:''}</svg><div><b>${n(balance)}<small>%</small></b><span>${last?'剩余':'段末剩余'}</span></div></div>
 <div class="qReset">${reading?'已用 '+n(reading[1])+'%':'暂无周额度快照'}${reset?'　·　'+cnDate(reset)+' '+time(reset)+(reset>data.until?' 重置':' 已过重置时间'):''}</div></section>
 <section class="paper trace"><div class="row between"><h2>余量走势</h2>${w?`<div class="periodSwitch"><button data-segment="${index-1}" aria-label="上一段" ${index===0?'disabled':''}>‹</button><span>第 ${index+1} / ${windows.length} 段</span><button data-segment="${index+1}" aria-label="下一段" ${last?'disabled':''}>›</button></div>`:''}</div>
 ${w?`<div class="traceSummary"><strong>${n(100-w.first)}% <em>→</em> ${n(100-w.last)}%</strong><span>${w.delta==null?'无法确认降幅':w.delta?'下降 '+n(w.delta)+' 个百分点':'余量未变'}</span></div>
 ${balancePlot(w.points,w.start,w.end)}
 <div class="traceFoot row between"><span>${cnDate(w.start)}${day(w.start)!==day(w.end)?'至'+cnDate(w.end):''} · ${n(w.points.length)} 条快照${w.points.some((p,i)=>i&&p.t-w.points[i-1].t>3600000)?' · 虚线处无记录':''}</span>${w.end>w.start?`<button class="link" data-id="${index}">查看这段请求 ›</button>`:''}</div>`:'<p class="noChart">暂无可比的周额度记录。</p>'}</section></div>
 <div class="qDaily"><section class="paper compare" style="--bar:${tint}"><div class="row between"><h2>每日对比</h2><div class="toggle">${Object.entries(opts).map(([key,[text]])=>`<button aria-pressed="${key===compare}" data-compare="${key}">${text}</button>`).join('')}</div></div>
 <p>${max?`${compareText}，${display(max)} ${unit}`:values.some(v=>v===0)?'有记录的日期均为 0':'缺少可比较的数据'}</p>
 <div class="dayBars">${days.map((d,i)=>{
  const v=values[i],title=i===6?'今天':md(d.date);
  return `<button data-pick="${i}" aria-pressed="${detailDay===i}" aria-label="${title} ${opts[compare][0]} ${n(v)}"><i style="height:${max&&v!=null?100*v/max:0}%"><strong>${v==null?'—':barText(v)}</strong></i><span>${title}</span></button>`
 }).join('')}</div></section>
 <section class="paper splitCard"><div class="row between"><h2>Token 构成</h2><span class="caption">${label}</span></div>
 <div class="splitValue" title="${n(chosen.total)} Token">${compact(chosen.total)}</div>
 <div class="parts" aria-label="当日 Token 分布">${parts.map(([,v,color])=>`<i style="background:${color};flex:${v}"></i>`).join('')}</div>
 ${parts.map(([name,v,color])=>`<div class="part"><i style="background:${color}"></i>${name}<b title="${n(v)}">${compact(v)}</b></div>`).join('')}
 <div class="hit">输入缓存命中率 <b>${percent(chosen.hit)}</b></div></section></div>
 <section class="paper hours"><div class="row between"><h2>${label}的用量分布</h2><div class="toggle"><button data-hours="total" aria-pressed="${hourly==='total'}">Token</button><button data-hours="count" aria-pressed="${hourly==='count'}">请求</button></div></div>
 <p>${big?`${pad(at)}:00–${pad(at+1)}:00 最集中，共 ${compact(big)}${hourLabel}`:'本机没有这一天的请求记录。'}</p>
 <div class="hourBars">${series.map((v,h)=>{
  const t=new Date(chosen.date+'T00:00:00');t.setHours(h);
  const future=+t>=data.until;
  const text=pad(h)+':00 · '+(future?'尚未到达':compact(v)+hourLabel);
  return `<button data-hourpick="${h}" ${future?'disabled':''} title="${text}" aria-label="${text}"><i style="height:${big?100*v/big:0}%;--hour:${future?'#f4f4f8':!v?'#e8e8ee':v===big?'#8341e4':'#c7a7f9'}"></i><span>${h%3?'':pad(h)}</span></button>`
 }).join('')}</div><div class="traceFoot row between"><span>点选柱子查看这一小时的请求</span><button class="link" data-daycheck>查看全天请求 ›</button></div></section>
 <details class="paper raw" ${extra?'open':''}><summary>原始读数与每日统计 <span>${windows.length} 段记录</span></summary>
 <div class="table"><table><thead><tr><th>观测时段</th><th>套餐</th><th>余量</th><th>下降百分点</th><th>快照</th><th>预计重置</th><th></th></tr></thead><tbody>${ranges}</tbody></table></div>
 <p class="small">按重置时间与套餐标记分段，跨段不累加降幅。共发现 ${windows.reduce((num,w)=>num+w.reversals,0)} 次不超过 1 个百分点的回跳。走势图中虚线表示超过一小时没有快照。</p>
 <div class="table"><table><thead><tr><th>日期</th><th>余量</th><th>下降百分点</th><th>峰值时段</th><th>Token</th><th>未缓存输入</th><th>输出</th><th>请求</th><th>命中率</th><th>强度</th></tr></thead><tbody>${days.map(d=>`<tr><td>${d.date}</td><td>${d.readings}</td><td>${n(d.drop)}</td><td>${d.count?pad(d.byHour.indexOf(Math.max(...d.byHour)))+':00':'—'}</td><td>${n(d.total)}</td><td>${n(d.fresh)}</td><td>${n(d.output)}</td><td>${n(d.count)}</td><td>${percent(d.hit)}</td><td>${n(d.pulse?.score)}</td></tr>`).join('')}</tbody></table></div></details>`;
 if(w)bindPlot($('quota'),w.points,w.start,w.end);
}
$('quota').onclick=e=>{
 const b=e.target.closest('button');if(!b||b.disabled)return;
 const t=b.dataset;
 if(t.id!=null){
   const w=data.windows[+t.id];definePeriod(w.start,w.end);location.hash='inspect';return;
 }
 if(t.hourpick!=null||t.daycheck!=null){
   const a=new Date(data.days[detailDay].date+'T00:00:00');
   if(t.hourpick!=null)a.setHours(+t.hourpick);
   const end=new Date(a);end.setHours(a.getHours()+(t.hourpick!=null?1:24));
   definePeriod(+a,Math.min(+end-1,data.until));location.hash='inspect';return;
 }
 if(t.segment!=null)segmentStart=+t.segment===data.windows.length-1?null:data.windows[+t.segment].start;
 if(t.pick!=null)detailDay=+t.pick;
 if(t.compare)compare=t.compare;
 if(t.hours)hourly=t.hours;
 const key=Object.keys(t)[0];
 quota();
 $('quota').querySelector('[data-'+key+'="'+t[key]+'"]')?.focus({preventScroll:true});
};
let fromTime,toTime,preset='1',editing=0;
const customButton=$('presets').querySelector('[data-period="custom"]');
const datesOfDay=i=>[+new Date(data.days[i].date+'T00:00:00'),i===6?data.until:+new Date(data.days[i+1].date+'T00:00:00')-1];
function definePeriod(a,b,key='custom'){
 fromTime=a;toTime=b;preset=key;
 $('own1').value=$('own2').value='';
 $('notes').open=false;
 closeTime();if(tab()==='inspect')inspect();
}
function initPeriod(key='1'){
 if(key==='today'||key==='yesterday')definePeriod(...datesOfDay(key==='today'?6:5),key);
 else definePeriod(Math.max(data.start,data.until-Number(key)*3600000),data.until,key);
}
function closeTime(){
 $('checkForm').hidden=true;customButton.setAttribute('aria-expanded','false');
 $('rangeEdit').setAttribute('aria-expanded','false');
 $('checkResult').hidden=false;
 for(const el of $('presets').children)el.setAttribute('aria-pressed',preset===el.dataset.period);
}
function showDates(){
 const a=$('from').dataset.date,b=$('to').dataset.date;
 $('dateStrip').innerHTML=data.days.map(({date},i)=>{
   const dt=new Date(date+'T00:00:00'),active=date===(editing?b:a);
   return `<button type="button" data-index="${i}" aria-label="${cnDate(dt)}" aria-pressed="${active}" class="${date>=a&&date<=b?'inside':''}"><small>${i===6?'今天':'周'+'日一二三四五六'[dt.getDay()]}</small><b>${dt.getDate()}</b></button>`
 }).join('');
 for(const [i,k] of ['from','to'].entries()){
   $(k).classList.toggle('editing',editing===i);
   $(k).querySelector('button').textContent=cnDate($(k).dataset.date+'T00:00:00');
 }
 $('formError').textContent='';
 $('editingHint').textContent=editing?'正在选结束日期':'正在选开始日期';
}
function editTime(){
 if(!$('checkForm').hidden){$('cancelRange').click();return}
 editing=0;$('checkForm').hidden=false;$('checkResult').hidden=true;
 customButton.setAttribute('aria-expanded','true');$('rangeEdit').setAttribute('aria-expanded','true');
 for(const btn of $('presets').children)btn.setAttribute('aria-pressed',btn===customButton);
 for(const el of [$('own1'),$('own2')])el.defaultValue=el.value;
 $('checkForm').querySelector('.timePair').innerHTML=[fromTime,toTime].map((t,i)=>{
   const side=i?'结束':'开始';
   return `<div class="timeSide" id="${i?'to':'from'}" data-date="${day(t)}"><span>${side}</span><button type="button" aria-label="选择${side}日期"></button><div class="timeFields">${time(t).split(':').map((v,j)=>`<input inputmode="numeric" aria-label="${side}${j?'分钟':'小时'}" autocomplete="off" maxlength="2" value="${v}">`).join('<b>:</b>')}</div></div>`
 }).join('');
 for(const [i,k] of ['from','to'].entries()){
   $(k).onclick=e=>{if(e.target.tagName!=='INPUT'){editing=i;showDates()}};
   for(const input of $(k).querySelectorAll('input')){
     input.onfocus=()=>{editing=i;showDates();input.select()};
     input.oninput=()=>{input.value=input.value.replace(/\D/g,'');$('formError').textContent=''};
     input.onblur=()=>{if(input.value)input.value=pad(input.value)};
   }
 }
 showDates();
}
$('presets').onclick=e=>{
 const key=e.target.dataset.period;
 if(key==='custom')editTime();else if(key)initPeriod(key);
};
$('rangeEdit').onclick=editTime;
$('cancelRange').onclick=()=>{
 for(const el of [$('own1'),$('own2')])el.value=el.defaultValue;
 closeTime();
};
$('checkForm').onkeydown=e=>{if(e.key==='Escape')$('cancelRange').click()};
$('dateStrip').onclick=e=>{
 const btn=e.target.closest('button');if(!btn)return;
 const date=data.days[btn.dataset.index].date;
 const single=$('from').dataset.date===$('to').dataset.date;
 $(editing?'to':'from').dataset.date=date;
 if(!editing&&single)$('to').dataset.date=date;
 if($('from').dataset.date>$('to').dataset.date)$(editing?'from':'to').dataset.date=date;
 editing=1;
 showDates();
};
$('checkForm').onsubmit=e=>{
 e.preventDefault();
 const [a,b]=['from','to'].map((k,i)=>{
   const [hh,mm]=Array.from($(k).querySelectorAll('input'),el=>el.value);
   if(!hh||!mm||+hh>23||+mm>59)return NaN;
   const t=Date.parse($(k).dataset.date+'T'+pad(hh)+':'+pad(mm));
   return i&&t<=data.until?Math.min(t+59999,data.until):t;
 });
 if(!Number.isFinite(a+b)){$('formError').textContent='请填写有效的 24 小时时间，例如 09:30。';return}
 if(a>=b||a<data.start||b>data.until){$('formError').textContent='结束时间应晚于开始时间，且不能超过 '+stamp(data.until)+'。';return}
 for(const el of [$('own1'),$('own2')]){
   if(el.value!==''&&(!/^\d+(\.\d+)?$/.test(el.value)||+el.value>100)){$('formError').textContent='手记余量请填写 0 到 100 之间的数字。';return}
 }
 fromTime=a;toTime=b;preset='custom';closeTime();if(tab()==='inspect')inspect();
};
function inspect(){
 const a=fromTime,b=toTime;
 $('rangeName').textContent=stamp(a)+' – '+(day(a)===day(b)?time(b):stamp(b));
 const c=check(data,a,b),prev=summarize(data.calls.filter(v=>v[0]>2*a-b && v[0]<=a));
 const hand=[$('own1').value,$('own2').value].map(x=>x===''?'—':n(+x)+'%');
 const measured=c.delta==null?(c.split?'中途切换了额度记录，不能跨段相减。':!c.n?'所选时段没有可比较的周额度快照。':'有效快照不足或读数有回退，无法确认降幅。'):
   `有记录的时段内，周额度下降 ${n(c.delta)} 个百分点。${c.first.t!==a||c.last.t!==b?'只覆盖有效快照之间的时间。':''}`;
 const readings=[['起点或此前',c.before],['时段内最早',c.first],['时段内最晚',c.last],['终点或此后',c.after]];
 const groups=new Map();
 for(const r of c.rows){if(!groups.has(r[1]))groups.set(r[1],[]);groups.get(r[1]).push(r)}
 const sorted=[...groups].map(([id,rs])=>({id,model:[...new Set(rs.map(row=>row[5]))].join(' / '),...summarize(rs)})).sort((x,y)=>y.fresh-x.fresh);
 const same=2*a-b>=data.start;
 const title=c.delta==null?(c.split?'这段时间跨了不同的额度记录':'快照不足，无法确认额度变化'):c.delta===0?'首尾快照的剩余额度相同':`周额度从 ${rest(c.first)} 降到 ${rest(c.last)}`;
 const activity=c.stats.count?`本机有 ${n(c.stats.sessions)} 个会话发出 ${n(c.stats.count)} 次请求`:'这段时间本机没有记录到请求';
 const coverage=c.n? (day(c.first.t)===day(c.last.t)?time(c.first.t)+'–'+time(c.last.t):stamp(c.first.t)+'–'+stamp(c.last.t)):'';
 const finding=c.delta==null?measured:c.delta===0?coverage+' 的首尾读数均为 '+rest(c.first)+'。':`${coverage} 的快照显示下降 ${n(c.delta)} 个百分点。`;
 const caveat=c.stats.count?'本机记录无法确定每个会话消耗的额度。':c.delta?'可进一步核对其他设备、云端任务或延迟计量。':'本机日志不覆盖其他设备和云端任务。';
 const points=data.points.filter(p=>p.t>=a&&p.t<=b);
 const bins=Array(Math.max(1,Math.min(36,Math.ceil((b-a)/60000)))).fill(0);
 for(const [t] of c.rows)bins[Math.min(bins.length-1,Math.floor((t-a)/(b-a)*bins.length))]++;
 const peak=Math.max(1,...bins),tick=(b-a)/bins.length;
 const hotStart=a+tick*bins.indexOf(peak),hotEnd=hotStart+tick;
 const hhmmss=t=>time(t)+':'+pad(new Date(t).getSeconds());
 const busiest=peak>=3&&tick>=60000?'其中 '+n(peak)+' 次集中在 '+(day(a)===day(b)?hhmmss(hotStart):stamp(hotStart))+'–'+(day(a)===day(b)?hhmmss(hotEnd):time(hotEnd))+'。':'';
 const rows=[[c.stats,'所选时段',a,b],...(same?[[prev,'上一时段',2*a-b,a]]:[])];
 const metrics=[['请求','count'],['未缓存输入','fresh'],['输出','output'],['命中率','hit']];
 const pointNote=c.n?`${n(c.n)} 条周额度快照`:'无周额度快照';
 $('checkResult').innerHTML=`<section class="paper verdict">
 <div class="row between"><h2 class="statLabel" style="--accent:var(--blue)">${bolt}核查结论</h2><button class="link" id="preview">脱敏报告 ›</button></div>
 <h3 aria-live="polite">${title}</h3><p>${finding}${activity}。${busiest}</p>
 ${hand.some(x=>x!=='—')?`<p>手记余量为 ${hand.join(' → ')}，未参与计算。</p>`:''}
 </section>
 <div class="qDaily">
 <section class="paper timeline"><div class="row between"><h2>额度与请求</h2><span class="caption">${pointNote}</span></div>
 ${points.length?balancePlot(points,a,b):''}
 <div class="requestBars" aria-label="本机请求分布">${bins.map((v,i)=>`<i style="height:${100*v/peak}%" title="${stamp(a+tick*i)} – ${time(a+tick*(i+1))} · ${v} 次请求"></i>`).join('')}</div>
 <div class="row between key"><span>剩余周额度</span><span>本机请求</span></div>
 </section>
 <section class="paper contrast"><h2>与上一时段对比</h2><div class="row key"><span>所选时段</span><span>前一等长时段</span></div>
 ${same?metrics.map(([label,k])=>{
   const x=c.stats[k],y=prev[k],max=k==='hit'?1:Math.max(1,x,y);
   return `<div class="compareRow"><span>${label}</span>${[x,y].map(v=>`<div><i style="width:${v/max*100}%"></i></div><b>${k==='hit'?percent(v):compact(v)}</b>`).join('')}</div>`
 }).join(''):'<p>前一等长时段超出了本次扫描范围。</p>'}</section></div>
 <section class="paper rank"><div class="row between"><h2>会话用量</h2><span class="caption">按未缓存输入排序</span></div>
 ${sorted.length?sorted.slice(0,5).map(s=>`<div class="rankRow"><strong>#${s.id}</strong><span>${safe(s.model)}</span><div><i style="width:${100*s.fresh/Math.max(1,sorted[0].fresh)}%"></i></div><b>${compact(s.fresh)}</b><span>${n(s.count)} 次请求</span></div>`).join(''):'<p>没有本机会话记录。</p>'}<p class="small">${caveat}</p></section>
 <section class="paper proof" id="proof">
 <div class="row between"><h2>核查依据</h2>
 <div class="toggle" id="proofSwitch" aria-label="核查依据分类">
 <button aria-pressed="true" aria-controls="observations">额度快照</button><button aria-pressed="false" aria-controls="comparison">时段对照</button><button aria-pressed="false" aria-controls="sessions">全部会话</button>
 </div></div>
 <div id="observations">
 <div class="observed">${readings.map(([,s],i)=>{
   if((i===0&&s&&s===c.first)||(i===3&&s&&s===c.last)||(i===2&&c.n===1))return '';
   const inside=i===1||i===2;
   const name=inside&&c.n===1?'时段内唯一快照':['开始前最近','时段内首条','时段内末条','结束后最近'][i];
   return `<div class="observedRow ${inside?'primary':''}"><i></i><span>${name}</span><time>${s?stamp(s.t)+':'+pad(new Date(s.t).getSeconds()):'暂无记录'}</time><b>${s?rest(s):'—'}</b></div>`
 }).join('')}</div>
 <p class="evidenceTip">${c.delta==null?measured:'只按所选时段内的首尾快照计算，时段外的读数仅供参考。'}</p>
 </div>
 <div id="comparison" hidden>
 <div class="dataLine dataHead"><span>统计项</span>${rows.map(([,label,x,y])=>`<span>${label}<small>${stamp(x)}<br>至 ${stamp(y)}</small></span>`).join('')}</div>
 ${[['请求次数',s=>n(s.count)],['未缓存输入',s=>n(s.fresh)],['每次未缓存',s=>s.count?n(Math.round(s.fresh/s.count)):'—'],['缓存命中率',s=>percent(s.hit)],['输出',s=>n(s.output)]].map(([label,value])=>`<div class="dataLine"><span>${label}</span>${rows.map(([s])=>`<b>${value(s)}</b>`).join('')}</div>`).join('')}
 <p class="evidenceTip">${same?'两段时长相同，按本机请求的记录时间统计。':'上一时段超出本次扫描范围，只显示所选时段。'}不含起点，包含终点。</p>
 </div>
 <div id="sessions" hidden>
 <p class="evidenceTip">${sorted.length?'共 '+n(sorted.length)+' 个会话。按未缓存输入排序，点开查看明细。':'这段时间没有本机会话记录。'}</p>
 ${sorted.map(s=>`<details class="sessionRow"><summary><b>#${s.id}</b><span>${safe(s.model)}</span><strong>${n(s.count)} 次请求</strong></summary>
 <div class="sessionValues">${[['未缓存输入',s.fresh],['缓存输入',s.cached],['输出',s.output]].map(([k,v])=>`<div>${k}<b>${n(v)}</b></div>`).join('')}</div></details>`).join('')}
 </div></section>`;
 $('proofSwitch').onclick=e=>{
   const active=e.target.closest('button');if(!active)return;
   for(const btn of $('proofSwitch').children){
     btn.setAttribute('aria-pressed',btn===active);
     $(btn.getAttribute('aria-controls')).hidden=btn!==active;
   }
 };
 bindPlot($('checkResult'),points,a,b);
 $('preview').onclick=()=>{
  modal('脱敏报告','<p>仅保留时间、余量、用量统计与匿名编号。分享前请检查时间、模型和手记读数。</p><pre id="report"></pre><div class="dialogControls"><button id="language" class="link">English</button><button class="action" id="save">下载报告</button></div>');
  let en=false;
  function show(){
   const tr=(cn,english)=>en?english:cn;
   const iso=t=>new Date(t).toISOString();
   $('report').textContent=[
     tr('# Codex 周额度核查','# Weekly Codex allowance review'),iso(a)+' — '+iso(b),
     tr('手记剩余百分比','Self-reported remaining')+'  '+hand.join(' → '),
     tr('时段内快照数','Samples inside')+'  '+c.n,
     ...readings.map(([label,s],i)=>tr(label,['At/before start','First inside','Last inside','At/after end'][i])+'  '+(s?iso(s.t)+'  '+rest(s)+'   reset '+iso(data.windows[s.i].reset*1000):'—')),
     tr(measured,c.delta==null?'Insufficient or discontinuous samples.':'Observed change between the first and last samples inside the range only, in percentage points: '+c.delta),
     tr('匿名会话 / 模型 / 请求 / 输入 / 其中缓存 / 输出','Session / Model / Requests / Input / Of which cached / Output'),
     ...sorted.map(s=>[s.id,s.model,s.count,s.input,s.cached,s.output].join(' / ')),
     tr('仅所选本地记录，无法排除其他设备、云端或延迟扣量。请核对服务端用量与重置。','Selected local records only. Other devices, cloud activity or delays are possible. Please review the server-side usage and reset history.')
   ].join('\n');
   $('language').textContent=en?'中文':'English';
  }
  show();$('language').onclick=()=>{en=!en;show()};
  $('save').onclick=()=>download('Codex-'+day(b)+'.md',$('report').textContent);
 };
}
function download(name,body){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
$('download').onclick=()=>{
 const {total,days,windows,latest}=data;
 download('刻度周报-'+day(data.until)+'.md',[
 '# 刻度 · '+day(data.start)+' 至 '+day(data.until),'更新于 '+stamp(data.until)+' 本机时间','',
 latest?'最后观测剩余周额度 '+n(100-latest[1])+'%':'暂无周额度读数',
 `本机 Codex 共 ${n(total.total)} Token，${n(total.count)} 次请求。输入缓存命中率 ${percent(total.hit)}。`,
 '','| 日期 | 周额度剩余 | 下降百分点 | Codex Token | 未缓存输入 | 输出 | 请求次数 | 六维强度 |','|---|---:|---:|---:|---:|---:|---:|---:|',
 ...days.map(d=>`| ${d.date} | ${d.readings} | ${n(d.drop)} | ${d.total} | ${d.fresh} | ${d.output} | ${d.count} | ${n(d.pulse?.score)} |`),
 '','## 周额度观测','',...windows.map(w=>`- ${stamp(w.start)} 至 ${stamp(w.end)}　剩余 ${n(100-w.first)}% → ${n(100-w.last)}%　${safe(w.plan)}`),
 '','按各段起止快照观察，不将跨段变化相加。本机日志不能覆盖云端及其他客户端。工作强度沿用 AI Daily Pulse 口径，包含本机多工具活动，不代表工时。'
 ].join('\n'));
};
function render(raw){
 data=Object.assign(organize(raw),raw);
 const {total,windows}=data;
 $('dates').textContent=new Date(data.start).getFullYear()+'年'+cnDate(data.start)+' – '+cnDate(data.until);
 $('status').textContent=(window.KEDU?'离线快照 ':'本机更新 ')+time(data.until);
 $('load').hidden=true;$('download').disabled=false;
 $('stopApp').hidden=!raw.installed||!!window.KEDU;
 $('footer').textContent=`已读 ${data.files} 份日志 · ${windows.length} 段周额度 · ${window.KEDU?'离线快照':'仅在本机处理'}`;
 const warnings=[];
 if(!total.count)warnings.push('没有找到最近七天的用量记录。请确认本机已有 Codex 会话。');
 if(data.failed||data.invalid)warnings.push(`有 ${data.failed} 份文件未读、${data.invalid} 条记录无效，统计可能不全。`);
 if(data.pulseError)warnings.push('工作强度暂不可用。可安装 Python 3.9 或更新版本后重新扫描，Codex 统计可独立查看。');
 $('warning').hidden=!warnings.length;$('warning').textContent=warnings.join(' ');
 meter();navigate();dayView();quota();
}
async function refresh(force=false){
 if(busy)return;
 busy=true;$('refresh').disabled=true;
 $('status').textContent='本机扫描中…';
 try{
   const r=await fetch('/api/week',{method:force?'POST':'GET',headers:{'X-Kedu':'local'}});
   if(!r.ok)throw Error();
   render(await r.json());
 }catch(e){
   $('status').textContent='未更新';
   $('load').hidden=true;$('warning').hidden=false;
   $('warning').textContent='无法刷新，请确认本机服务仍在运行，或重新双击“启动刻度.command”。';
   console.warn(e.message);
 }finally{busy=false;$('refresh').disabled=false}
}
if(window.KEDU){$('refresh').hidden=true;render(window.KEDU)}
else{
 $('refresh').onclick=()=>refresh(true);
 refresh();
 timer=setInterval(()=>{if(!document.hidden&&!$('modal').open&&(tab()!=='inspect'||(preset!=='custom'&&$('checkForm').hidden&&$('observations')?.hidden===false)))refresh()},180000);
}
