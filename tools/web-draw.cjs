// PODFLOW · Maxwell · MIT · one visible WebView2 per task, no shared download folder.
'use strict'
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto')
const {check}=require('./agent.cjs')
const identity={name:'ChatGPT 网页',ready:true,images:true}
function authorize(req){
  check(!req.webHost||['chrome','embedded'].includes(req.webHost),'请检查网页浏览器设置。')
  check(req.webConfirmed===true&&['blank','design'].includes(req.stage)&&!req.width&&
    !req.speed&&!req.model&&!req.fastConfirmed&&req.mapping!=='local','请单独确认网页制图，关闭 Codex 分组和加速选项。')
  check(req.provider==='web'||(req.provider==='mixed'&&req.stage==='design'&&req.quantity>=2),'混合模式至少需要两张商品图。')
  check(!req.autoDownload||req.autoDownload===true&&req.downloadAuthorized===true,'自动下载需要另行确认当前账号的授权。')
}
function available(){
  const file=process.env.PODFLOW_WEB_HOST
  return !!(file&&path.isAbsolute(file)&&path.basename(file)==='PODFLOW.Web.exe'&&fs.existsSync(file))
}
function verify(file,inputs){
  const s=fs.lstatSync(file)
  check(s.isFile()&&s.size>32&&s.size<=25*1024*1024,'网页下载的文件过大或不完整。')
  const bytes=fs.readFileSync(file)
  check(bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'||bytes.subarray(0,3).toString('hex')==='ffd8ff','网页下载的文件不是 PNG 或 JPEG。')
  check(!inputs.some(input=>bytes.equals(fs.readFileSync(input))),'下载内容与附件相同，请核对当前会话。')
}
const reasons={
  login:'请用「登录网页」打开专用浏览器并完成登录，再提交新任务。',
  challenge:'页面要求验证，已停止。请在「登录网页」中手动完成验证。',
  network:'无法载入 ChatGPT。请检查专用浏览器的网络连接，未重复提交。',
  limit:'网页提示限额或服务繁忙，已停止补位。请稍后核对，未自动重试。',
  layout:'无法确认空白对话框或网页布局已变化。请检查登录状态和页面。',
  upload:'网页未确认全部附件上传成功，没有发送提示词。',
  mismatch:'页面已切换、有其他对话或本次结果不唯一，已停止。',
  missing:'未能确认本次发送或下载，请检查专用浏览器中的会话。未自动重试。',
  download:'网页下载失败或图片格式无效，请在该账号的会话里核对原图。',
  timeout:'网页等待超时，请先核对当前会话。已发送的请求可能继续完成。',
  closed:'任务页已关闭，未自动重试。请先核对网页会话。',
  host:'专用浏览器启动失败，请检查桌面版及 WebView2。'
}
function windowTask(args){
  const probe=!args
  check(available(),reasons.host)
  const exe=process.env.PODFLOW_WEB_HOST
  const {cwd=path.dirname(exe),files=[],input='',variant='',autoDownload=false,onEvent=()=>{},signal}=args||{}
  const names=files.map(file=>{
    check(path.dirname(file)===cwd&&/^(base|motif)\.(png|webp|jpg)$/.test(path.basename(file))&&
      fs.lstatSync(file).isFile()&&fs.statSync(file).size<=20*1024*1024,'网页单张附件上限为 20 MB，请核对输入。')
    return path.basename(file)
  })
  check(!signal?.aborted,'已停止。')
  const thread='web-'+crypto.randomUUID()
  return new Promise((resolve,reject)=>{
    const child=cp.spawn(exe,[probe?'--probe':'--draw'],{cwd,stdio:['pipe','pipe','ignore'],windowsHide:false})
    let partial='',reason='closed',saved=false,submitted=false
    const kill=()=>{if(child.exitCode===null&&!child.killed)child.kill()}
    const timer=setTimeout(()=>{reason='timeout';kill()},probe?60000:900000)
    signal?.addEventListener('abort',kill,{once:true})
    child.on('error',()=>{reason='host'})
    child.stdin.on('error',()=>{reason='host'})
    child.stdout.setEncoding('utf8').on('data',chunk=>{
      const lines=(partial+chunk).split(/\r?\n/)
      partial=lines.pop()
      if(partial.length>80){reason='host';kill();return}
      for(const line of lines){
        try{
          if(line==='ready'){if(probe)saved=true;else onEvent({thread})}
          else if(line==='sent'){submitted=true;onEvent({started:true})}
          else if(line==='waiting')onEvent({waiting:true})
          else if(line==='saved'&&submitted&&!probe){saved=true;onEvent({receiving:true})}
          else if(Object.hasOwn(reasons,line)){reason=line;onEvent({failed:true,limited:line==='limit'})}
        }catch{reason='host';kill()}
      }
    })
    child.on('close',code=>{
      clearTimeout(timer)
      signal?.removeEventListener('abort',kill)
      if(!saved||code!==0||signal?.aborted)return reject(Error(reasons[reason]))
      resolve(probe?true:{thread,result:'网页下载完成，已关闭本任务的专用窗口。'})
    })
    child.stdin.end(JSON.stringify({owner:process.pid,files:names,prompt:input,variant,autoDownload}))
  })
}
function preflight(){
  check(require('./providers.cjs').find('pwsh'),'请安装 PowerShell 7 后再登记网页图片。')
  return windowTask()
}
module.exports={identity,authorize,verify,available,preflight,execute:windowTask}
