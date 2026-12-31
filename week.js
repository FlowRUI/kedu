'use strict';
const pad=n=>String(n).padStart(2,'0');
function day(t){const d=new Date(t);return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')}
function summarize(rows){
  let input=0,cached=0,output=0;
  const sessions=new Set();
  for(const [,id,i,c,o] of rows){sessions.add(id);input+=i;cached+=c;output+=o}
  const fresh=input-cached;
  return {count:rows.length,sessions:sessions.size,input,cached,output,total:input+output,fresh,hit:input?cached/input:null,average:rows.length?Math.round(fresh/rows.length):null};
}
function organize(raw){
  const days=[];
  const dt=new Date(raw.start);
  for(let n=0;n<7;n++,dt.setDate(dt.getDate()+1)){
    const date=day(dt),calls=raw.calls.filter(c=>day(c[0])===date);
    const pulse=raw.pulse.find(p=>p.date===date);
    const byHour=Array(24).fill(0);
    for(const [t,,i,,o] of calls){byHour[new Date(t).getHours()]+=i+o}
    days.push({date,calls,pulse,byHour,...summarize(calls)});
  }
  const windows=[],points=[];
  const week=raw.quota.filter(s=>s[3]===10080).map(s=>s[1]>100?[s[0],100,...s.slice(2)]:s);
  for(const [t,used,reset,,plan] of week){
    if(!reset)continue;
    let prev=windows.at(-1);
    // A response can round the same reset timestamp a few seconds differently.
    if(!prev||prev.plan!==plan||Math.abs(prev.reset-reset)>3||prev.last-used>1) {
      prev={start:t,first:used,last:used,plan,reset,points:[],reversals:0};
      windows.push(prev);
    }
    if(prev.last>used)prev.reversals++;
    const point={t,used,i:windows.length-1};
    points.push(point);prev.points.push(point);prev.last=used;prev.end=t;
  }
  for(const w of windows){
    w.delta=w.end>w.start&&w.last>=w.first?w.last-w.first:null;
  }
  for(const d of days){
    const start=+new Date(d.date+'T00:00:00'),next=new Date(start);
    next.setDate(next.getDate()+1);
    const period=check({calls:d.calls,points},start,+next-1);
    d.drop=period.delta;
    d.readings=period.split?'跨段':!period.first?'无快照':period.n===1?'单次快照':(100-period.first.used)+'% → '+(100-period.last.used)+'%';
  }
  return {days,windows,points,total:summarize(raw.calls),latest:week.at(-1)};
}
function check(data,from,to){
  const rows=data.calls.filter(c=>c[0]>from&&c[0]<=to);
  const {points}=data;
  const before=points.findLast(p=>p.t<=from),after=points.find(p=>p.t>=to);
  const inner=points.filter(p=>p.t>=from && p.t<=to);
  const first=inner[0],last=inner.at(-1);
  const split=!!first&&first.i!==last.i;
  const delta=inner.length>1&&last.t>first.t&&!split&&last.used>=first.used?last.used-first.used:null;
  return {before,after,first,last,split,delta,n:inner.length,rows,stats:summarize(rows)};
}
function quotaBudget(latest,until){
  const reset=latest?.[2]*1000||null;
  const remaining=latest&&(!reset||reset>until)?100-latest[1]:null;
  const hours=reset>until?(reset-until)/3600000:null;
  const budget=hours==null?null:Math.round(remaining/Math.max(hours/24,1)*10)/10;
  const countdown=hours==null?'—':hours<1?'不足 1 小时':(hours>=24?Math.floor(hours/24)+'天':'')+Math.floor(hours%24)+'小时';
  return {reset,remaining,budget,countdown};
}
function menuSummary(raw){
  const {days,latest,windows}=organize(raw),today=days[6];
  const plan=quotaBudget(latest,raw.until);
  let trend=[];
  if(today.drop!=null && plan.reset>raw.until){
    const midnight=+new Date(today.date+'T00:00:00');
    const points=windows.at(-1).points.filter(p=>p.t>=midnight);
    // Keep both ends of each bucket so sampling cannot invent an hour-long gap.
    const width=Math.min(3600000,Math.ceil((points.at(-1).t-points[0].t+1)/24));
    const bucket=p=>Math.floor((p.t-points[0].t)/width);
    trend=points.filter((p,i)=>points.length<=48 || !i || i===points.length-1 ||
      bucket(p)!==bucket(points[i-1]) || bucket(p)!==bucket(points[i+1])).map(p=>[p.t,100-p.used]);
  }
  const pulse=today.pulse;
  return {until:raw.until,observed:latest?.[0],...plan,trend,
    tiboDeadline:raw.tibo?.kind==='scheduled'?raw.tibo.deadline:null,
    drop:today.drop,score:pulse?.score,hit:today.hit,count:today.count,average:today.average,
    sessions:today.sessions,scores:days.map(d=>d.pulse?.score??null),
    main:pulse?.main,sub:pulse?.sub,done:pulse?.done,
    partial:!!(raw.failed||raw.invalid)};
}
if(typeof module!=='undefined')module.exports={organize,check,summarize,quotaBudget,menuSummary};
