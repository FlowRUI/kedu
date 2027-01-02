#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn,spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const {join}=path;
const args=process.argv.slice(2),has=flag=>args.includes(flag);
const mac=process.platform==='darwin',win=process.platform==='win32';
const root=has('--root')?args[args.indexOf('--root')+1]:null;
if(has('--root')&&(!root||root.startsWith('--')))throw Error('--root 需要隔离测试目录');
const home=root?path.resolve(root):os.homedir();
const data=mac?join(home,'Library','Application Support'):win?
  (!root&&process.env.LOCALAPPDATA||join(home,'AppData','Local')):
  (!root&&process.env.XDG_DATA_HOME||join(home,'.local','share'));
const dir=join(data,'Kedu','app'),marker=join(dir,'.kedu-installed.json');
const bundle=join(home,'Applications','刻度.app');
const menu=win?join(!root&&process.env.APPDATA||join(home,'AppData','Roaming'),'Microsoft','Windows','Start Menu','Programs','刻度.lnk'):
  join(data,'applications','kedu.desktop');
let desktop=join(home,'Desktop',mac?'刻度.app':win?'刻度.lnk':'刻度.desktop');
const url='http://127.0.0.1:18431';
const stat=p=>fs.lstatSync(p,{throwIfNoEntry:false});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const owned=stat(marker)?.isFile()?JSON.parse(fs.readFileSync(marker,'utf8')):null;
const menuBar=mac&&(has('--menubar')||owned?.menuBar===true);
const trayExe=join(dir,'KeduTray.exe');
const tray=win&&(has('--open')?!!owned?.tray:!has('--web'));
const quote=s=>"'"+s.replaceAll("'","'\\''")+"'";
const psQuote=s=>"'"+s.replaceAll("'","''")+"'";

async function running(expectTray=false){
  let r;
  try {r=await fetch(url,{headers:{Connection:'close'},redirect:'manual',signal:AbortSignal.timeout(1200)});}
  catch(e){if(e.cause?.code==='ECONNREFUSED')return false;throw Error('本机端口 18431 未响应');}
  if(!r.ok||!(await r.text()).includes('<title>刻度 · AI 工作周报</title>'))throw Error('18431 端口已被其他应用占用');
  if(expectTray&&r.headers.get('X-Kedu-Tray')!=='1')throw Error('请先关闭普通版刻度，再启动托盘版。');
  return true;
}
async function stop(){
  if(root||!owned)return;
  if(await running()){
    const res=await fetch(url+'/api/stop',{method:'POST',headers:{'X-Kedu':'local',Connection:'close'},redirect:'error',signal:AbortSignal.timeout(2000)});
    if(!res.ok||!(await res.json()).ok)throw Error('请先关闭手动启动的刻度服务，再重试。');
    for(let i=0;i<50;i++){await delay(100);if(!await running())break;}
    if(await running())throw Error('本机服务尚未退出，请稍后再试。');
  }
  // Windows keeps the image locked briefly after the server releases its port.
  if(win&&owned.tray&&stat(trayExe)){
    for(let i=0;i<50;i++){
      try{fs.closeSync(fs.openSync(trayExe,'r+'));return;}
      catch(e){if(!['EPERM','EACCES','EBUSY'].includes(e.code))throw e;}
      await delay(100);
    }
    throw Error('请先右键退出刻度托盘，再重试。');
  }
}
async function open(){
  if(root)throw Error('隔离测试目录不启动服务');
  if(tray){
    const child=spawn(trayExe,[process.execPath],{cwd:dir,detached:true,stdio:'ignore'});
    await new Promise((resolve,reject)=>child.once('spawn',resolve).once('error',reject));
    child.unref();
    for(let i=0;i<120;i++){
      await delay(100);
      if(await running(true)){console.log('刻度已启动，请查看任务栏右下角的波形图标。');return;}
      if(child.exitCode!==null)break;
    }
    throw Error('托盘启动失败，请检查 Node.js 20+ 和本机端口 18431。');
  }
  if(menuBar){
    // The old menu app may still be quitting after its server releases the port.
    const launch=owned?.menuBar&&!has('--open')?['-n',bundle]:[bundle];
    if(spawnSync('/usr/bin/open',launch).status!==0)throw Error('请从桌面打开刻度。');
    return;
  }
  if(!await running()){
    const env={...process.env,KEDU_INSTALLED:'1'};
    const python=[env.PYTHON3,'python3','python'].filter(Boolean).find(exe=>{
      const p=spawnSync(exe,['--version'],{encoding:'utf8',windowsHide:true,timeout:2500});
      return p.status===0&&/^Python 3\./.test(p.stdout||p.stderr);
    });
    if(!python)console.log('未找到 Python 3，可使用 Codex 基础分析。');
    env.PYTHON3=python||join(dir,'python-unavailable');
    const child=spawn(process.execPath,[join(dir,'server.cjs'),'--no-open'],
      {cwd:dir,env,detached:true,stdio:'ignore',windowsHide:true});
    child.unref();
    for(let i=0;i<50;i++){await delay(100);if(await running())break;}
    if(!await running())throw Error('启动失败，请检查 Node 版本、完整安装包及本机 18431 端口。');
  }
  console.log('刻度已就绪  '+url);
  const result=spawnSync(mac?'open':win?'explorer.exe':'xdg-open',[url],{windowsHide:true,stdio:'ignore',timeout:5000});
  if(result.error||(!win&&result.status!==0))throw Error('请手动打开 '+url);
}

function launchers(files){
  const entry=join(dir,'install.cjs'),args=root?' --root '+quote(home):'';
  if(win){
    const invoke="if(Test-Path -LiteralPath "+psQuote(process.execPath)+"){& "+psQuote(process.execPath)+" "+psQuote(entry)+" --open}else{& node.exe "+psQuote(entry)+" --open}";
    const command="& { $ErrorActionPreference='Stop';try { "+invoke+"; if ($LASTEXITCODE -ne 0){throw 'failed'} } catch { Add-Type -AssemblyName PresentationFramework; [Windows.MessageBox]::Show('刻度启动失败，请检查 Node.js 20+ 和端口 18431。') } }";
    const tmp=fs.mkdtempSync(join(root?home:os.tmpdir(),'kedu-'));
    try{
      const packaged=join(__dirname,'KeduTray.exe');
      if(tray&&stat(packaged)?.isFile()){
        files.set(trayExe,fs.readFileSync(packaged));
      }else if(tray){
        const framework=join(process.env.SystemRoot,'Microsoft.NET');
        const compiler=['Framework64','Framework'].map(f=>join(framework,f,'v4.0.30319','csc.exe')).find(f=>stat(f)?.isFile());
        if(!compiler)throw Error('请安装 .NET Framework 4.8，或使用 --web 安装普通版。');
        const exe=join(tmp,'KeduTray.exe');
        const refs=['System','System.Core','System.Xml','System.Drawing','System.Windows.Forms','System.Net.Http',
          'System.Web.Extensions','WindowsBase','PresentationCore','PresentationFramework','System.Xaml'];
        const build=spawnSync(compiler,['/noconfig','/nologo','/target:winexe','/optimize+','/codepage:65001',
          '/lib:'+join(path.dirname(compiler),'WPF'),...refs.map(r=>'/reference:'+r+'.dll'),
          '/win32icon:kedu.ico','/resource:Tray.xaml,Tray.xaml','/out:'+exe,'Tray.cs'],
          {cwd:__dirname,stdio:'inherit',windowsHide:true});
        if(build.status!==0)throw Error('托盘编译失败，原安装未更改。请检查 .NET Framework 4.8 或用 --web 安装普通版。');
        files.set(trayExe,fs.readFileSync(exe));
      }
      const lnk=join(tmp,'entry.lnk');
      const script=`$ErrorActionPreference='Stop'
$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:KEDU_LINK)
if ($env:KEDU_TRAY) { $s.TargetPath=$env:KEDU_TRAY } else { $s.TargetPath=(Get-Command powershell.exe).Source; $s.WindowStyle=7 }
$s.Arguments=$env:KEDU_ARGS
$s.IconLocation=$env:KEDU_ICON
$s.Save()`;
      const r=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,env:{...process.env,
        KEDU_LINK:lnk,KEDU_ICON:join(dir,'kedu.ico'),KEDU_TRAY:tray?trayExe:'',
        KEDU_ARGS:tray?'"'+process.execPath+'"':'-NoProfile -NonInteractive -WindowStyle Hidden -Command "'+command+'"'}});
      if(r.status!==0)throw Error('无法创建开始菜单快捷方式。');
      files.set(menu,fs.readFileSync(lnk));
    }finally{fs.rmSync(tmp,{recursive:true,force:true});}
  }else{
    const launcher=mac?join(bundle,'Contents','MacOS','Kedu'):join(dir,'open.sh');
    const alert=mac?`/usr/bin/osascript -e 'display alert "刻度启动失败" message "请检查 Node.js 20 及以上版本和端口 18431，或手动打开 http://127.0.0.1:18431。"'`:
      `notify-send '刻度启动失败' '请检查 Node.js 20 及以上版本和端口 18431。'`;
    if(!menuBar)files.set(launcher,`#!/bin/sh
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
for node in ${quote(process.execPath)} node ${mac?'/Applications/ChatGPT.app/Contents/Resources/node "$HOME/Applications/ChatGPT.app/Contents/Resources/node"':''}; do
  if "$node" -e 'process.exit(+process.versions.node.split(".")[0]<20?1:0)' 2>/dev/null; then
    "$node" ${quote(entry)} --open${args} && exit 0
    break
  fi
done
${alert}
exit 1
`);
    if(mac){
      files.set(join(bundle,'Contents','Resources','kedu.icns'),files.get(join(dir,'kedu.icns')));
      files.set(join(bundle,'Contents','Info.plist'),`<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>local.kedu.week</string>
<key>CFBundleName</key><string>刻度</string>
<key>CFBundleDisplayName</key><string>刻度</string>
<key>CFBundleExecutable</key><string>Kedu</string>
<key>CFBundleIconFile</key><string>kedu.icns</string>
<key>CFBundleShortVersionString</key><string>${require('./update.cjs').version}</string>
<key>CFBundleVersion</key><string>6</string>
${menuBar?'<key>KeduNode</key><string>'+process.execPath.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</string>':''}
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSUIElement</key><true/>
</dict></plist>\n`);
      if(menuBar){
        const tmp=fs.mkdtempSync(join(root?home:os.tmpdir(),'kedu-build-'));
        const app=join(tmp,'刻度.app'),contents=join(app,'Contents');
        try{
          for(const part of ['MacOS','Resources'])fs.mkdirSync(join(contents,part),{recursive:true});
          for(const name of ['Info.plist','Resources/kedu.icns'])
            fs.writeFileSync(join(contents,name),files.get(join(bundle,'Contents',name)));
          const build=spawnSync('/usr/bin/swiftc',['-parse-as-library','-target',(process.arch==='arm64'?'arm64':'x86_64')+'-apple-macosx13.0','-O',join(__dirname,'MenuBar.swift'),'-o',join(contents,'MacOS/Kedu')],{stdio:'inherit'});
          if(build.status!==0)throw Error('菜单栏编译失败，原安装未更改。');
          if(spawnSync('/usr/bin/codesign',['--force','--sign','-',app],{stdio:'inherit'}).status!==0)throw Error('菜单栏本地签名失败。');
          for(const name of ['MacOS/Kedu','_CodeSignature/CodeResources'])
            files.set(join(bundle,'Contents',name),fs.readFileSync(join(contents,name)));
        }finally{fs.rmSync(tmp,{recursive:true,force:true})}
      }
    }else{
      const exec=launcher.replace(/["`$\\]/g,'\\$&').replaceAll('%','%%');
      files.set(menu,`[Desktop Entry]
Type=Application
Name=刻度
Exec="${exec}"
Icon=${join(dir,'kedu.png')}
Terminal=false
Categories=Utility;
`);
    }
  }
  if(has('--desktop')||owned?.desktop)files.set(desktop,mac?null:files.get(menu));
}

async function main(){
  if(+process.versions.node.split('.')[0]<20)throw Error('请使用 Node.js 20 或更高版本。');
  if(has('--stop')){await stop();return;}
  if(has('--open')){if(!owned)throw Error('请先安装刻度。');return open();}
  if(has('--tray')&&(!win||has('--web')))throw Error('--tray 仅适用于 Windows，不能与 --web 同用。');
  const legacyDesktop=desktop;
  if(win&&!root&&(has('--desktop')||owned?.desktop)){
    const location=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
      "[Console]::OutputEncoding=[Text.Encoding]::UTF8; [Environment]::GetFolderPath('DesktopDirectory')"],
      {windowsHide:true,encoding:'utf8'});
    const folder=location.stdout?.trim();
    if(folder&&path.isAbsolute(folder))desktop=join(folder,'刻度.lnk');
  }
  const files=new Map(),uninstall=has('--uninstall');
  if(!uninstall){
    const list=fs.readFileSync(join(__dirname,'install-files.txt'),'utf8').trim().split(/\r?\n/);
    for(const name of list){
      if(!/^(?:vendor\/)?[\p{L}\d_-][\p{L}\d._-]*$/u.test(name))throw Error('安装清单文件名无效。');
      const source=join(__dirname,name);
      if(!stat(source)?.isFile())throw Error('请先完整解压安装包，缺少 '+name);
      files.set(join(dir,name),fs.readFileSync(source));
    }
    for(const name of ['install.cjs','server.cjs','index.html','kedu.icns','kedu.png','kedu.ico'])
      if(!files.has(join(dir,name)))throw Error('安装清单缺少 '+name);
    if(root)fs.mkdirSync(home,{recursive:true});
    launchers(files);
  }else if(!owned){console.log('没有检测到本安装器创建的刻度。');return;}
  if(!owned&&(stat(dir)||mac&&stat(bundle)))throw Error('目标目录已存在，未覆盖任何内容。');
  const dirs=new Set(),old=new Map();
  const priorDesktop=win&&owned?.tray===undefined?legacyDesktop:desktop;
  for(const [key,digest] of Object.entries(owned?.files||{})){
    const p=key==='@desktop'?priorDesktop:key==='@menu'?menu:key.startsWith('@mac/')?join(bundle,key.slice(5)):join(dir,key);
    if(p!==menu&&p!==priorDesktop&&!p.startsWith(dir+path.sep)&&!p.startsWith(bundle+path.sep))throw Error('安装记录无效');
    old.set(p,digest);
  }
  // Never replace a foreign shortcut, linked folder or modified file.
  for(const p of new Set([...old.keys(),...files.keys()])){
    for(let d=path.dirname(p);d===dir||d===bundle||d.startsWith(dir+path.sep)||d.startsWith(bundle+path.sep);d=path.dirname(d)){
      if(stat(d)?.isSymbolicLink())throw Error('安装目录存在符号链接，请检查。');
      dirs.add(d);
    }
    const s=stat(p);if(!s)continue;
    const valid=mac&&p===desktop?s.isSymbolicLink()&&fs.readlinkSync(p)===bundle:s.isFile()&&hash(fs.readFileSync(p))===old.get(p);
    if(!valid||!old.has(p))throw Error('保留已有文件，操作已取消。请先移走 '+p);
  }
  await stop();
  for(const p of old.keys())if(!files.has(p))fs.rmSync(p,{force:true});
  if(uninstall){
    fs.unlinkSync(marker);
    fs.rmSync(join(dir,'.kedu-tibo.json'),{force:true});
    fs.rmSync(join(dir,'.kedu-update.json'),{force:true});
    for(const d of [...dirs].sort((a,b)=>b.length-a.length))if(stat(d)&&!fs.readdirSync(d).length)fs.rmdirSync(d);
    console.log('刻度已卸载，保留统计与其他文件。');return;
  }
  const record={desktop:files.has(desktop),menuBar,tray,files:{}};
  for(const [p,body] of files){
    fs.mkdirSync(path.dirname(p),{recursive:true});
    if(body===null){if(!stat(p))fs.symlinkSync(bundle,p);}
    else{
      if(menuBar&&p.endsWith('/MacOS/Kedu')){
        const tmp=fs.mkdtempSync(join(path.dirname(p),'build-'));
        try{
          fs.writeFileSync(join(tmp,'Kedu'),body,{mode:0o755});
          fs.renameSync(join(tmp,'Kedu'),p);
        }finally{fs.rmSync(tmp,{recursive:true,force:true})}
      }else fs.writeFileSync(p,body);
      if(!win&&(/(\.command|\.desktop|\.sh|\/MacOS\/Kedu)$/.test(p)))fs.chmodSync(p,0o755);
    }
    const key=p===desktop?'@desktop':p===menu?'@menu':p.startsWith(bundle+path.sep)?'@mac/'+path.relative(bundle,p):path.relative(dir,p);
    record.files[key]=body===null?null:hash(body);
  }
  fs.writeFileSync(marker,JSON.stringify(record));
  console.log('刻度已安装到 '+dir+'\n入口 '+(mac?bundle:menu));
  if(!has('--no-open')&&!root)await open();
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
