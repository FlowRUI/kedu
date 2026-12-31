'use strict';
const fs=require('node:fs');

function announcement({data,meta},now){
  const generated=Date.parse(meta.generated_at);
  if(!Number.isFinite(generated)||Math.abs(now-generated)>3600000)throw Error('公告源未更新');
  const scheduled=data.scheduled_reset;
  // Only explicit Tibo posts. Never use an AI watch probability or a community observation.
  for(const item of [scheduled,data.latest_reset]){
    if(item?.source?.type!=='x_post'||item.source.author!=='thsottiaux'||!/^\d{15,22}$/.test(item.id))continue;
    const at=Date.parse(item.announced_at),card=item.reset_type==='banked';
    if(!Number.isFinite(at)||at>now||(!card&&item.reset_type!=='regular'))continue;
    if(item===scheduled){
      if(item.status!=='scheduled')continue;
      const deadline=Date.parse(item.scheduled_for)||null;
      if(deadline&&deadline<=at)continue;
      return {at,id:item.id,kind:card?'cardSoon':'scheduled',deadline};
    }
    if(now-at<86400000)return {at,id:item.id,kind:card?'card':'reported'};
  }
  return {kind:'none'};
}

function detector(file){
  let state=null;
  if(file&&fs.existsSync(file)){
    try{state=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
  }
  function save(value){
    if(file)fs.writeFileSync(file,JSON.stringify(value),{mode:0o600});
    state=value;
  }
  async function check(){
    const now=Date.now(),night=new Date(now);
    night.setHours(21,0,0,0);
    if(night>now)night.setDate(night.getDate()-1);
    if(!state||state.checked>=+night)return;
    // Reserve this evening before fetching so wakeups, restarts and failures cannot trigger a loop.
    const attempt={checked:now,kind:'offline'};
    save(attempt);
    let result;
    try{
      const res=await fetch('https://codex-resets.com/api/v1/status',{
        redirect:'error',signal:AbortSignal.timeout(6000),headers:{'User-Agent':'Kedu/1.0 (+https://github.com/FlowRUI/kedu)'}
      });
      if(!res.ok)return;
      result=announcement(await res.json(),Date.now());
    }catch{return}
    if(state===attempt)save({checked:now,...result});
  }
  async function enable(on){
    if(!on)save(null);
    else if(!state)state={checked:0};
    await check();
  }
  function status(quota){
    if(!state)return null;
    const {kind,deadline,at}=state;
    if(kind==='scheduled'||kind==='reported'){
      const weeks=quota.filter(s=>s[3]===10080&&s[2]);
      const gain=weeks.find((s,i)=>i&&s[0]>=at&&s[4]===weeks[i-1][4]&&s[1]<weeks[i-1][1]-1);
      if(gain)return {...state,kind:'recovered',observed:gain[0]};
    }
    if(deadline&&deadline<=Date.now())return {...state,kind:'elapsed'};
    return state;
  }
  return {check,enable,status};
}
module.exports={detector,announcement};
