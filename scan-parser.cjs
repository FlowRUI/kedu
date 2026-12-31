'use strict';

const { createReadStream } = require('node:fs');
const shortTag = s => typeof s === 'string' && /^[a-z0-9_-]{1,48}$/i.test(s) ? s : '';
const modelPattern = /^gpt-[0-9]+(?:\.[0-9]+)?(?:-(?:mini|nano|codex|pro|sol|luna|astra|max|spark|high))*$/i;
const versionPattern = /^\d+(\.\d+){1,3}(?:-(?:alpha|beta|rc)\.\d+)?$/;
const integer = n => Number.isSafeInteger(n) && n >= 0;

function createParser(fzstd) {
  const threads = new Map(), logs = new Map(), parents = new Map(), agents = new Map();
  function session(id) {
    if (!threads.has(id)) threads.set(id, threads.size + 1);
    return threads.get(id);
  }

  async function add(path, stamp) {
    if(stamp && logs.get(path)?.stamp===stamp) return;
    const log = {events:[], samples:[], users:[], completions:[], invalid:0, missing:0};
    let sid, sub=false, version='', model='';
    function read(line) {
      if (!line.trim()) return;
      // Large response_item records carry tool output and messages, not usage.
      if (/^\s*\{(?:\s*"timestamp"\s*:\s*"[^"]+",)?\s*"type"\s*:\s*"response_item"/.test(line)) return;
      let row;
      try { row=JSON.parse(line); } catch { log.invalid++; return; }
      const p=row?.payload;
      if (!p || typeof p !== 'object') { log.invalid++; return; }
      if (row.type === 'session_meta') {
        sid=session(p.id || p.session_id || Symbol());
        const spawn=p.source?.subagent?.thread_spawn;
        const parent=spawn?.parent_thread_id || p.parent_thread_id;
        sub=!!(p.source?.subagent || p.source === 'subagent' || parent);
        if(parent) parents.set(p.id || p.session_id,parent);
        if(/^\/root(?:\/[\w-]{1,40})+$/.test(spawn?.agent_path))
          agents.set(sid,spawn.agent_path.split('/').at(-1));
        version=typeof p.cli_version === 'string' && versionPattern.test(p.cli_version) ? p.cli_version : '';
        model='';
        return;
      }
      if (row.type === 'turn_context') { model=p.model; return; }
      const direct=row.type === 'token_usage_record';
      if (!direct && row.type !== 'event_msg') return;
      const t=typeof row.timestamp === 'string' ? Date.parse(row.timestamp) : NaN;
      if (!Number.isFinite(t)) { log.invalid++; return; }
      if (sid == null) sid=session(p.thread_id || Symbol());
      if (!direct) {
        if (p.type === 'user_message') { log.users.push({t,sid}); return; }
        if (p.type === 'task_complete' || p.type === 'turn_complete') { log.completions.push({t,sid}); return; }
        if (p.type !== 'token_count') return;
        const limits=p.rate_limits;
        for (const w of [limits?.primary,limits?.secondary]) {
          if (!w) continue;
          const mins=w.window_minutes, used=w.used_percent, reset=w.resets_at;
          if (!integer(mins) || !mins || !Number.isFinite(used) || used<0) { log.missing++; continue; }
          const validReset=integer(reset) && reset*1000>t && reset<=8640000000000;
          if (!validReset) log.missing++;
          log.samples.push({t,sid,used,mins,reset:validReset ? reset : null,
            limit_id:shortTag(limits.limit_id),plan_type:shortTag(limits.plan_type)});
        }
      }
      const u=direct ? p.usage : p.info?.last_token_usage;
      if (!u) { if (direct) log.invalid++; return; }
      const input=u.input_tokens, cached=u.cached_input_tokens ?? 0, output=u.output_tokens;
      if (![input,cached,output].every(integer) || cached>input) { log.invalid++; return; }
      if (!input && !output) return;
      const thread=direct && p.thread_id ? session(p.thread_id) : sid;
      const total=(direct ? p.thread_token_usage : p.info?.total_token_usage)?.total_tokens;
      const cumulative=integer(total) && total ? 'c:'+thread+':'+total : '';
      const key=direct && typeof p.response_id === 'string' && p.response_id ? 'r:'+p.response_id :
        cumulative || 't:'+thread+':'+t+':'+[input,cached,output];
      const name=p.model || model;
      log.events.push({t,sid:thread,input,cached,output,sub,version,
        model:typeof name === 'string' && modelPattern.test(name) ? name : '未识别',direct,key,cumulative});
    }

    const decoder=new TextDecoder();
    let tail='';
    function consume(chunk,done) {
      const lines=(tail+decoder.decode(chunk,{stream:!done})).split('\n');
      tail=done ? '' : lines.pop();
      for (const line of lines) read(line);
    }
    try {
      const z=/\.zst$/i.test(path) ? new (fzstd || require('fzstd')).Decompress(consume) : null;
      for await (const chunk of createReadStream(path)) {
        if (z) z.push(chunk,false);
        else consume(chunk,false);
      }
      if (z) z.push(new Uint8Array(),true);
      else consume(new Uint8Array(),true);
      logs.set(path,{...log,stamp});
    } catch { throw new Error('日志读取或解压失败'); }
  }

  function finish(paths) {
    const batch=[...logs.entries()].filter(([key])=>!paths||paths.has(key)).map(([,l])=>l);
    const out={events:[],samples:[],users:[],completions:[],invalid:0,missing:0,duplicates:0,legacy:0};
    for (const l of batch) { out.invalid+=l.invalid; out.missing+=l.missing; }
    const sorted=field=>batch.flatMap(l=>l[field]).sort((a,b)=>a.t-b.t);
    const events=sorted('events'), firstDirect=new Map(), replaced=new Set(), seen=new Set();
    // A resumed session may begin with legacy records and later log both formats.
    for (const e of events) if (e.direct) {
      if (!firstDirect.has(e.sid)) firstDirect.set(e.sid,e.t);
      if (e.cumulative) replaced.add(e.cumulative);
    }
    for (const {direct,key,cumulative,...event} of events) {
      if (!direct && (event.t>=firstDirect.get(event.sid) || replaced.has(cumulative))) { out.legacy++; continue; }
      if (seen.has(key)) { out.duplicates++; continue; }
      seen.add(key);
      out.events.push(event);
    }
    for (const field of ['samples','users','completions']) {
      const unique=new Set();
      for (const row of sorted(field)) {
        const key=JSON.stringify(row);
        if (unique.has(key)) continue;
        unique.add(key);
        out[field].push(row);
      }
    }
    return out;
  }
  function labels(events,names) {
    const active=new Set(events.map(e=>e.sid));
    const titles={},subs=new Set(events.filter(e=>e.sub).map(e=>e.sid));
    for(const [id,sid] of threads){
      if(!active.has(sid)) continue;
      if(parents.has(id)) subs.add(sid);
      const seen=new Set();
      for(let key=id; key && !seen.has(key); key=parents.get(key)){
        if(names.has(key)){
          titles[sid]=names.get(key)+(key!==id&&agents.has(sid)?' · '+agents.get(sid):'');
          break;
        }
        seen.add(key);
      }
    }
    return {titles,subIds:[...subs]};
  }
  return {add,finish,labels};
}
module.exports={createParser};
