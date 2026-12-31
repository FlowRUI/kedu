'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createParser}=require('./scan-parser.cjs');
const fzstd=require('./vendor/fzstd.cjs');
const home=process.env.CODEX_HOME||path.join(os.homedir(),'.codex');
function day(t){
 const dt=new Date(t);
 return [dt.getFullYear(),String(dt.getMonth()+1).padStart(2,'0'),String(dt.getDate()).padStart(2,'0')].join('-');
}
const parser=createParser(fzstd);
function sessionNames(){
 const names=new Map();
 let index;
 try{index=fs.readFileSync(path.join(home,'session_index.jsonl'),'utf8')}catch{return names}
 // The session index is append-only. Never fall back to prompts or previews.
 for(const line of index.split('\n')){
   if(!line.trim())continue;
   let row;
   try{row=JSON.parse(line)}catch{continue}
   if(!row?.id || typeof row.thread_name!=='string')continue;
   const name=row.thread_name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim();
   if(!name || /(?:[a-z]:[\\/]|~\/|\/(?:Users|home|tmp|private|var)\/|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})/i.test(name))
     names.delete(row.id);
   else names.set(row.id,name);
 }
 return names;
}
async function scan(until=Date.now()){
 const first=new Date(until);first.setHours(0,0,0,0);first.setDate(first.getDate()-6);
 const start=+first;
 const paths=new Set();
 let files=0,failed=0;
 for(const folder of ['sessions','archived_sessions']){
   const dir=path.join(home,folder);
   if(!fs.existsSync(dir))continue;
   for (const entry of fs.readdirSync(dir,{recursive:true,withFileTypes:true})){
     if(!entry.isFile() || !/^rollout-.*\.jsonl(?:\.zst)?$/.test(entry.name))continue;
     const file=path.join(entry.parentPath||entry.path,entry.name);
     try{
       const info=fs.statSync(file);
       if(info.mtimeMs<start)continue;
       await parser.add(file,info.size+':'+info.mtimeMs);paths.add(file);files++;
     }catch{failed++}
   }
 }
 const d=parser.finish(paths);
 for(const k of ['events','users','completions','samples'])d[k]=d[k].filter(r=>r.t>=start&&r.t<=until);
 return {...d,...parser.labels(d.events,sessionNames()),start,until,files,failed};
}
module.exports={scan,day};
