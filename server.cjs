'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {execFile}=require('node:child_process');
const run=require('node:util').promisify(execFile);
const {scan,day}=require('./scan.cjs');
const installed=process.env.KEDU_INSTALLED==='1';
const port=18431,host='127.0.0.1:'+port;
const base='http://'+host;
const media={'/':'text/html','/week.js':'application/javascript','/view.js':'application/javascript','/style.css':'text/css'};
let current, pending;
const pulseByDay=new Map();
async function collect(){
  const end=Date.now(),today=day(end);
  const pulse=run(process.env.PYTHON3||(process.platform==='win32'?'python':'python3'),['-X','utf8','-B',path.join(__dirname,'pulse.py'),today,pulseByDay.has(today)?'1':'7'],{timeout:150000})
    .then(({stdout})=>stdout.trim().split('\n').map(x=>JSON.parse(x)))
    .catch(()=>[]);
  const raw=await scan(end);
  const results=await pulse;
  for (const item of results) pulseByDay.set(item.date,item);
  const {events,samples,start,until,files,failed,invalid,missing,legacy,duplicates}=raw;
  // Whitelist only anonymous measurements. No session IDs, file names or messages.
  current={installed,start,until,files,failed,invalid,missing,legacy,duplicates,
    pulse:[...pulseByDay.values()].filter(d=>d.date>=day(start)&&d.date<=today),pulseError:!results.length,
    calls:events.map(e=>[e.t,e.sid,e.input,e.cached,e.output,e.model]),
    quota:samples.filter(s=>s.limit_id==='codex'||!s.limit_id).map(s=>[s.t,s.used,s.reset,s.mins,s.plan_type])};
  return current;
}
const app=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  res.setHeader('X-Content-Type-Options','nosniff');
  const fail=status=>{res.statusCode=status;res.end()};
  if(req.headers.host!==host||(req.headers.origin && req.headers.origin!==base))return fail(403);
  const url=req.url;
  if(url==='/api/stop'&&req.method==='POST'){
    if(!installed||req.headers['x-kedu']!=='local')return fail(403);
    res.setHeader('Content-Type','application/json');
    res.end('{"ok":true}');
    app.close();
    return;
  }
  if(url==='/api/week' && (req.method==='POST'||req.method==='GET')){
    if(req.headers['x-kedu']!=='local')return fail(403);
    try{
      if(!pending && (!current||req.method==='POST'||Date.now()-current.until>180000))pending=collect().finally(()=>pending=null);
      res.setHeader('Content-Type','application/json; charset=utf-8');
      res.end(JSON.stringify(await(pending||current)));
    }catch{fail(500)}
    return;
  }
  if(req.method!=='GET'||!Object.hasOwn(media,url))return fail(404);
  res.setHeader('Content-Type',media[url]+'; charset=utf-8');
  res.end(fs.readFileSync(path.join(__dirname,url==='/'?'index.html':url.slice(1))));
});
function openPage(){
  console.log('刻度已就绪  '+base);
  if(!process.argv.includes('--no-open'))execFile(process.platform==='darwin'?'open':process.platform==='win32'?'explorer':'xdg-open',[base],()=>{});
}
app.on('error',async err=>{
  if(err.code==='EADDRINUSE'){
    try{
      const r=await fetch(base,{redirect:'error',signal:AbortSignal.timeout(2000)});
      if((await r.text()).includes('<title>刻度 · AI 工作周报</title>')){openPage();return;}
    }catch{}
  }
  console.error('无法启动，请确认本机 18431 端口没有被其他应用占用。');process.exitCode=1;
});
app.listen(port,'127.0.0.1',openPage);
