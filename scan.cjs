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
 return {...d,start,until,files,failed};
}
module.exports={scan,day};
