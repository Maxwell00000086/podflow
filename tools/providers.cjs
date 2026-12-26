// PODFLOW · Maxwell · MIT · a fixed set of local executables. No command templates from the UI.
'use strict'
const cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=require('./runtime.cjs').root
const win=process.platform==='win32'
const system=path.join(process.env.SystemRoot||'C:\\Windows','System32')
const homes=[...(process.env.PATH||'').split(path.delimiter),
  path.join(process.env.ProgramFiles||'','PowerShell','7'),
  path.join(process.env.LOCALAPPDATA||'','Microsoft','WinGet','Links'),
  path.join(os.homedir(),'.local','bin'),path.join(process.env.APPDATA||'','npm')]
const file=f=>{try{return fs.statSync(f).isFile()}catch{return false}}
function capture(bin,args){
  if(!bin)return {ok:false,text:''}
  const r=cp.spawnSync(bin.exe,[...bin.args,...args],{encoding:'utf8',windowsHide:true,timeout:12000,
    stdio:['ignore','pipe','pipe'],cwd:os.tmpdir(),maxBuffer:512*1024})
  return {ok:r.status===0,text:((r.stdout||'')+'\n'+(r.stderr||'')).trim()}
}
let appx
function packages(){
  if(!win)return []
  if(!appx){
    const p=path.join(system,'WindowsPowerShell','v1.0','powershell.exe')
    const cmd="[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-AppxPackage -Name 'OpenAI.Codex*' | ForEach-Object { $_.InstallLocation }"
    appx=capture({exe:p,args:[]},['-NoProfile','-NonInteractive','-Command',cmd]).text.split(/\r?\n/).map(t=>t.trim()).filter(path.isAbsolute)
  }
  return appx
}
function find(name){
  if(!['pwsh','codex','claude'].includes(name))throw Error('未知运行环境')
  const exe=win?name+'.exe':name
  if(name==='codex'){
    const js=path.join(root,'.local','runtime','node_modules','@openai','codex','bin','codex.js')
    if(file(js))return {exe:process.execPath,args:[js]}
  }
  for(const folder of homes){
    if(!path.isAbsolute(folder)||path.resolve(folder).toLowerCase()===root.toLowerCase())continue
    const p=path.join(folder,exe)
    if(file(p))return {exe:p,args:[]}
    if(name==='codex'){
      const js=path.join(folder,'node_modules','@openai','codex','bin','codex.js')
      if(file(js))return {exe:process.execPath,args:[js]}
    }
  }

  if(win&&name!=='claude'){
    for(const home of packages()){
      const p=path.join(home,name==='codex'?'app/resources/codex.exe':'dependencies/native/powershell/pwsh.exe')
      if(file(p))return {exe:p,args:[]}
    }
  }
}
function probeOne(id){
  const codex=id==='codex',bin=find(id)
  const report={id,name:codex?'Codex':'Claude Code',ready:false,images:false,version:'',reason:''}
  const stop=reason=>({...report,reason})
  if(!bin)return stop('未安装或未找到 '+report.name+' CLI')
  const version=capture(bin,['--version'])
  if(!version.ok)return stop('命令不可用，请更新 CLI')
  report.version=version.text.match(/\d+\.\d+\.\d+/)?.[0]||''
  const help=capture(bin,codex?['exec','--help']:['--help'])
  const flags=codex?['--json','--ephemeral','--no-subagents','--ignore-user-config','--sandbox','--skip-git-repo-check','--image']:['--output-format','--no-session-persistence','--tools','--verbose']
  if(!help.ok||flags.some(f=>!help.text.includes(f)))return stop('CLI 缺少运行参数，请更新')
  const auth=capture(bin,codex?['login','status']:['auth','status'])
  if(!auth.ok)return stop(codex?'请运行 codex login':'请运行 claude auth login')
  if(codex){
    if(!/logged in using chatgpt/i.test(auth.text))return stop('请使用 ChatGPT 登录，工作台不切换到 API 计费')
    const features=capture(bin,['features','list'])
    report.images=features.ok&&/^image_generation\s+.+\btrue\s*$/mi.test(features.text)&&!!find('pwsh')
  }else{
    let method
    try{method=JSON.parse(auth.text).authMethod}catch{}
    if(!['claude.ai','oauth_token'].includes(method))return stop('请用 Claude 账户登录，检查 CLI 版本')
  }
  report.ready=true
  return report
}
function detect(){
  const agents=['codex','claude'].map(probeOne)
  return {node:process.versions.node,powershell:!!find('pwsh'),agents}
}
async function fastest(){
  return require('./speed.cjs').catalogue(find('codex'))
}
async function environment(){
  const report=detect()
  report.capacity=require('./queue.cjs').capacity()
  const codex=report.agents.find(a=>a.id==='codex')
  report.acceleration=codex?.images&&codex?.ready?await fastest():null
  return report
}
function command(id,kind,files,profile=null){
  if(profile&&(id!=='codex'||kind==='plan'||kind==='vision'))throw Error('仅 Codex 制图任务支持速度选项。')
  if(id==='claude'&&kind==='plan'&&!files.length)return ['-p','--verbose','--output-format','stream-json','--no-session-persistence','--tools','','--disallowedTools','mcp__*']
  if(id!=='codex')throw Error('此执行者只支持无附件文字任务')
  const args=['exec','--json','--ephemeral','--skip-git-repo-check','--color','never','--sandbox','read-only',
    '--ignore-user-config','--no-subagents','--disable','apps','--disable','shell_tool','--disable','hooks']
  if(kind==='plan'||kind==='vision')args.push('--disable','image_generation')
  if(kind==='vision')args.push('--output-schema','review.schema.json')
  if(profile)args.push(...require('./speed.cjs').argumentsFor(profile))
  for(const f of [...files].reverse())args.splice(1,0,'-i',f)
  args.push('-')
  return args
}
// Only publish phase changes and the final reply. Never forward raw JSONL or stderr.
function event(line){
  let x
  try{x=JSON.parse(line)}catch{return}
  if(x.type==='thread.started'&&/^[a-f0-9-]{32,40}$/i.test(x.thread_id))return {thread:x.thread_id}
  if(x.type==='turn.started'||x.type==='system'&&x.subtype==='init')return {started:true}
  if(x.type==='item.completed'&&x.item?.type==='agent_message'&&typeof x.item.text==='string')return {result:x.item.text}
  if(x.type==='item.started'&&x.item?.type==='image_generation')return {drawing:true}
  if(x.type==='turn.completed')return {complete:true}
  if(x.type==='result'&&!x.is_error&&typeof x.result==='string')return {complete:true,result:x.result}
  if(x.type==='error'&&/rate.?limit|usage.?limit|quota|429/i.test(x.message||x.error?.message||''))return {limited:true}
  if(x.type==='turn.failed'||x.type==='result'&&x.is_error)return {failed:true}
}
function execute({provider,kind,files,input,cwd,onEvent,stopped,timeout,profile,signal}){
  const bin=find(provider)
  if(!bin)throw Error('未找到可执行的 Agent')
  return new Promise((resolve,reject)=>{
    const task=cp.spawn(bin.exe,[...bin.args,...command(provider,kind,files,profile)],{cwd,windowsHide:true,stdio:['pipe','pipe','pipe']})
    let buffer='',why='',result='',thread='',complete=false,failed=false,diagnostic=''
    const stop=msg=>{
      if(why)return
      why=msg
      if(task.pid&&task.exitCode===null){
        if(win)cp.execFile(path.join(system,'taskkill.exe'),['/PID',String(task.pid),'/T','/F'],{windowsHide:true,timeout:5000},()=>{})
        else task.kill('SIGTERM')
      }
      clearTimeout(timer);clearInterval(watch)
      reaper=setTimeout(()=>{
        if(task.exitCode===null)try{task.kill('SIGKILL')}catch{}
        task.stdout.destroy();task.stderr.destroy();task.stdin.destroy();task.unref()
        reject(Error(why))
      },6000)
    }
    let reaper
    const timer=setTimeout(()=>stop('执行超时，已停止。不会自动重试。'),timeout)
    const watch=setInterval(()=>{try{if(stopped())stop('已按要求停止。')}catch{stop('控制记录不可读。')}},500)
    const interrupt=()=>stop('工作台已请求中断。')
    signal?.addEventListener('abort',interrupt,{once:true})
    function consume(line){
      const e=event(line)
      if(!e)return
      if(e.result)result=e.result
      if(e.thread)thread=e.thread
      if(e.complete)complete=true
      if(e.failed)failed=true
      if(e.limited)stop('服务暂时受限，已停止补位。请在 Codex 检查额度。')
      try{onEvent(e)}catch{stop('写入任务进度失败')}
    }
    task.stdout.setEncoding('utf8')
    task.stdout.on('data',text=>{
      buffer+=text
      let n
      while((n=buffer.indexOf('\n'))>=0){consume(buffer.slice(0,n));buffer=buffer.slice(n+1)}
      if(buffer.length>40*1024*1024)stop('任务回报过大')
    })
    task.stderr.on('data',chunk=>{
      const s=chunk.toString()
      if(/rate_limit|usage limit|quota|429/i.test(s))diagnostic='服务暂时受限，请在对应 CLI 核对使用情况。'
      if(/not logged in|authentication|401/i.test(s))diagnostic='登录已失效，请先登录对应的 CLI。'
    })
    task.once('error',()=>{why='Agent 启动失败，请重新检查环境。'})
    task.once('close',code=>{
      signal?.removeEventListener('abort',interrupt)
      if(buffer)consume(buffer)
      clearTimeout(timer);clearInterval(watch);clearTimeout(reaper)
      if(why||code!==0||!complete||failed)return reject(Error(why||diagnostic||'Agent 未成功结束，请检查登录、网络和模型可用性。'))
      resolve({thread,result:result.trim()})
    })
    task.stdin.on('error',()=>{})
    task.stdin.end(input,'utf8')
  })
}
module.exports={inspect:(file,base)=>require('./quality.cjs').inspect(file,base,find('pwsh')),find,detect,fastest,environment,probeOne,event,command,execute,capture}
if(require.main===module){
  if(process.argv[2]==='login'){
    const bin=find('codex')
    if(!bin){console.error('未找到 Codex CLI，请先运行 Setup.cmd。');process.exitCode=1}
    else process.exitCode=cp.spawnSync(bin.exe,[...bin.args,'login'],{stdio:'inherit'}).status??1
  }else console.log(JSON.stringify(detect(),null,2))
}
