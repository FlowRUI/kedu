'use strict';
const fs=require('node:fs'),{join}=require('node:path'),{tmpdir}=require('node:os');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const version='1.4.0';
const releases='https://github.com/FlowRUI/kedu/releases';
const cache=join(__dirname,'.kedu-update.json');
const win=process.platform==='win32';

function newer(tag){
  return typeof tag==='string'&&/^v\d+\.\d+\.\d+$/.test(tag)&&tag.slice(1).localeCompare(version,'en',{numeric:true})>0;
}
async function latest(){
  const res=await fetch(releases+'/latest',{redirect:'manual',signal:AbortSignal.timeout(8000)});
  const url=res.headers.get('location'),prefix=releases+'/tag/';
  if(res.status!==302||!url?.startsWith(prefix))throw Error('无法读取刻度版本');
  return url.slice(prefix.length);
}

let last;
async function check(){
  const day=new Date().toDateString();
  // A click can discover a replacement release in the separate installer process.
  if((!last||newer(last.tag))&&fs.existsSync(cache)){
    try{last=JSON.parse(fs.readFileSync(cache,'utf8'))}catch{}
  }
  if(last?.day!==day){
    last={day};
    try{last.tag=await latest()}catch{}
    try{fs.writeFileSync(cache,JSON.stringify(last),{mode:0o600})}catch{}
  }
  if(newer(last.tag))return last.tag;
}

async function asset(tag,name){
  const options={redirect:'manual',signal:AbortSignal.timeout(45000)};
  let res=await fetch(releases+'/download/'+tag+'/'+name,options);
  if(res.status===302){
    const url=new URL(res.headers.get('location'));
    if(url.origin!=='https://release-assets.githubusercontent.com')throw Error('下载地址不匹配');
    res=await fetch(url,options);
  }
  if(!res.ok)throw Error('无法下载 '+name);
  return Buffer.from(await res.arrayBuffer());
}

// Run independently of the tray and its server. The existing installer stops both after preflight.
async function install(tag){
  if(!newer(tag))throw Error('无效版本');
  const current=await latest();
  if(tag!==current){
    fs.writeFileSync(cache,JSON.stringify({day:new Date().toDateString(),tag:current}),{mode:0o600});
    throw Error('版本已变更');
  }
  const name=win?'kedu-windows.zip':'kedu.zip';
  const sums=await asset(tag,'SHA256SUMS.txt');
  const bytes=await asset(tag,name);
  const digest=createHash('sha256').update(bytes).digest('hex');
  if(!sums.toString().split(/\r?\n/).includes(digest+'  '+name))throw Error('安装包校验失败');
  const cwd=fs.mkdtempSync(join(tmpdir(),'kedu-update-'));
  const options={cwd,windowsHide:true};
  try{
    fs.writeFileSync(join(cwd,name),bytes);
    if(win)execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
      'Expand-Archive -LiteralPath kedu-windows.zip -DestinationPath . -ErrorAction Stop'],options);
    else execFileSync('/usr/bin/ditto',['-x','-k',name,'.'],options);
    execFileSync(process.execPath,[join(cwd,'kedu','install.cjs'),win?'--tray':'--menubar'],options);
  }finally{fs.rmSync(cwd,{recursive:true,force:true,maxRetries:3})}
}
if(require.main===module)install(process.argv[2]).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={version,check,install};
