// PODFLOW · Maxwell · MIT · install a private unpacked connector, no registry changes or Chrome flags.
'use strict'
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto')
const {check,filesAt}=require('./agent.cjs')
const port=38417
const address='127.0.0.1'
const label='ChromeConnector'
const protocol=3
const timeout=90000
function folder(){
  const local=process.env.LOCALAPPDATA
  check(local&&path.isAbsolute(local),'请在 Windows 桌面上准备 Chrome 连接器。')
  return filesAt(local,['maxwell','PODFLOW',label])
}
function secret(){
  const text=fs.readFileSync(filesAt(folder(),['pair.js']),'utf8')
  const key=text.match(/^const PODFLOW_PAIR="([a-f0-9]{64})"\n?$/)
  check(key,'连接配置异常，请重新准备 Chrome 扩展。')
  return key[1]
}
function prepare(){
  const dir=folder()
  fs.mkdirSync(dir,{recursive:true})
  const key=filesAt(dir,['pair.js'])
  if(!fs.existsSync(key))fs.writeFileSync(key,'const PODFLOW_PAIR="'+crypto.randomBytes(32).toString('hex')+'"\n',{flag:'wx'})
  secret()
  for(const name of ['manifest.json','open.js','panel.html','panel.js','transfer.js','gpt-page.js']){
    const from=path.resolve(__dirname,'..',name==='gpt-page.js'?'desktop':'chrome',name)
    const dest=filesAt(dir,[name])
    if(!fs.existsSync(dest)||!fs.readFileSync(dest).equals(fs.readFileSync(from)))fs.copyFileSync(from,dest)
  }
  return dir
}
function available(){
  try{return !!secret()&&fs.existsSync(filesAt(folder(),['manifest.json']))}catch{return false}
}
const mac=(key,text)=>crypto.createHmac('sha256',key).update(text).digest('hex')
const nonce=()=>crypto.randomBytes(16).toString('hex')
const errors={login:'请在 Chrome 里登录 ChatGPT。',challenge:'网页需要验证，请先在 Chrome 手动完成。',limit:'网页达到使用上限，暂停派发。',layout:'网页没有就绪，请检查页面或登录状态。',upload:'网页未确认全部附件，未发送。',mismatch:'网页对话变更或图片不唯一，请人工检查。',closed:'任务页关闭，未重发。',missing:'无法确定网页提交结果，请先检查会话。',download:'下载失败，请检查原会话。',timeout:'本张等待超时，未自动重试。'}
function create(key,listenPort=port){
  const waiting=new Map(),used=new Set()
  let server,client='',last=0,watchdog,incompatible=false,wake
  function finish(t,closed=false){
    t.ok({thread:'chrome-'+t.id,result:closed?'Chrome 已回传原图，本任务页已关闭。':'Chrome 已回传原图。为保护草稿或因连接中断，未确认关页。'})
  }
  function abortAll(msg){for(const t of [...waiting.values()])t.saved?finish(t):t.fail(Error(msg))}
  function stop(){
    clearInterval(watchdog)
    wake?.()
    abortAll('本批已结束。')
    if(server){
      const closing=server
      server=null
      closing.close()
      closing.closeIdleConnections()
      // Give the last acknowledgement time to flush. Chromium may leave an unused,
      // preconnected socket open that otherwise holds the desktop status process alive.
      setTimeout(()=>closing.closeAllConnections(),350).unref()
    }
    used.clear()
  }
  function post(payload,args){
    const id=nonce()
    return new Promise((resolve,reject)=>{
      const end=(fn,v)=>{
        clearTimeout(waiting.get(id)?.closeTimer)
        waiting.delete(id)
        clearTimeout(timer)
        args.signal?.removeEventListener('abort',cancel)
        fn(v)
      }
      const fail=e=>end(reject,e),cancel=()=>fail(Error('已停止。'))
      const timer=setTimeout(()=>{
        const t=waiting.get(id)
        if(t?.saved)finish(t)
        else fail(Error(payload.probe?'请在 Chrome 的扩展菜单打开 PODFLOW 连接页并保留标签，再提交。':errors.timeout))
      },payload.probe?timeout:895000)
      waiting.set(id,{id,payload,args,fail,ok:v=>end(resolve,v),taken:false,sent:false})
      wake?.()
      args.signal?.addEventListener('abort',cancel,{once:true})
      if(args.signal?.aborted)cancel()
    })
  }
  async function route(data){
    const {op,instance}=data
    check(/^[a-f0-9-]{36}$/.test(instance),'Chrome 连接信息缺失。')
    if(data.protocol!==protocol){
      incompatible=true
      if(!client)abortAll('连接器已更新，请刷新 Chrome 的 PODFLOW 连接页，再检查连接。')
      return {update:true}
    }
    if(!client)client=instance
    if(client!==instance)return {other:true}
    last=Date.now()
    if(op==='poll'){
      if(![...waiting.values()].some(t=>!t.taken)){
        check(!wake,'正在等待任务')
        await new Promise(resolve=>{
          const timer=setTimeout(()=>wake?.(),8500)
          wake=()=>{clearTimeout(timer);wake=null;resolve()}
        })
      }
      const list=[]
      for(const item of waiting.values()){
        if(!item.taken){item.taken=true;list.push({id:item.id,probe:!!item.payload.probe})}
      }
      return {list,active:[...waiting.keys()]}
    }
    const t=waiting.get(data.id)
    if(!t||!t.taken)return {stop:true}
    const {args,payload}=t
    if(op==='job'&&!t.loaded){
      t.loaded=true
      return payload
    }
    if(op==='fail'){
      if(t.saved)finish(t)
      else t.fail(Error(Object.hasOwn(errors,data.reason)?errors[data.reason]:errors.missing))
      return {end:true}
    }
    if(!t.loaded)return {stop:true}
    if(payload.probe){
      if(op==='ready')t.ok(true)
      else t.fail(Error(errors.login))
      return {end:true}
    }
    if(op==='opened'&&!t.opened){
      t.opened=true;args.onEvent({thread:t.id});return {ok:true}
    }
    if(op==='sent'&&t.opened&&!t.sent){
      t.sent=true;args.onEvent({started:true});return {ok:true}
    }
    if(op==='waiting'&&t.sent){
      args.onEvent({waiting:true});return {ok:true}
    }
    if(op==='image'&&t.sent&&!t.saved&&!t.checking){
      check(typeof data.base64==='string'&&data.base64.length<=35*1024*1024,'下载过大')
      const bytes=Buffer.from(data.base64,'base64')
      const file=filesAt(args.cwd,['web-result.bin'])
      args.onEvent({receiving:true})
      fs.writeFileSync(file,bytes,{flag:'wx'})
      t.checking=true
      try{
        require('./web-draw.cjs').verify(file,args.files)
        const sample=await require('./quality.cjs').inspect(file,file,require('./providers.cjs').find('pwsh'))
        check(sample.image.w>=256&&sample.image.h>=256,'图片尺寸不足')
      }catch{
        if(fs.existsSync(file))fs.unlinkSync(file)
        return {invalid:true}
      }finally{t.checking=false}
      if(!waiting.has(t.id))return {stop:true}
      t.saved=true
      // Download is complete. Loss of the close acknowledgement must not lose the original.
      t.closeTimer=setTimeout(()=>finish(t),12000)
      return {saved:true}
    }
    if(op==='closed'&&t.saved){
      finish(t,data.closed===true)
      return {end:true}
    }
    return {stop:true}
  }
  async function serve(req,res){
    try{
      const origin=req.headers.origin||''
      if(req.method!=='POST'||req.url!=='/podflow'||req.headers.host!==address+':'+listenPort||
          !/^chrome-extension:\/\/[a-p]{32}$/.test(origin))throw Error()
      const chunks=[]
      let length=0
      for await(const chunk of req){
        length+=chunk.length
        if(length>36*1024*1024)throw Error()
        chunks.push(chunk)
      }
      const {body,token,signature}=JSON.parse(Buffer.concat(chunks))
      if(typeof body!=='string'||!/^[a-f0-9-]{36}$/.test(token)||used.has(token)||signature!==mac(key,'ask:'+token+body))throw Error()
      used.add(token)
      const result=JSON.stringify(await route(JSON.parse(body)))
      res.setHeader('Content-Type','application/json')
      if(!server)res.setHeader('Connection','close')
      res.setHeader('Cache-Control','no-store')
      res.end(JSON.stringify({result,signature:mac(key,'reply:'+token+result)}))
    }catch{res.writeHead(403);res.end()}
  }
  async function listen(){
    check(!server,'已有 Chrome 连接。')
    server=http.createServer(serve)
    server.headersTimeout=15000
    server.requestTimeout=30000
    await new Promise((resolve,reject)=>{
      server.once('error',()=>reject(Error('Chrome 连接端口正忙，请检查其他工作台是否正在出图。')))
      server.listen(listenPort,address,resolve)
    })
    watchdog=setInterval(()=>{
      if(last&&Date.now()-last>125000)abortAll('Chrome 连接页已失联，已停止补位，请检查已有任务。')
    },3000)
  }
  async function connected(ms=65000){
    try{
      await listen()
      const end=Date.now()+ms
      while(!last&&!incompatible&&Date.now()<end)await new Promise(r=>setTimeout(r,150))
      check(!incompatible||last,'连接器已更新，请刷新 Chrome 的 PODFLOW 连接页，再检查连接。')
      return !!last
    }finally{stop()}
  }
  async function preflight(){
    check(require('./providers.cjs').find('pwsh'),'请安装 PowerShell 7。')
    try{
      await listen()
      return await post({probe:true},{})
    }catch(e){stop();throw e}
  }
  function execute(args){
    const files=args.files.map(f=>{
      check(path.dirname(f)===args.cwd&&fs.lstatSync(f).isFile()&&fs.statSync(f).size<=20*1024*1024,'网页附件上限为 20 MB')
      const name=path.basename(f)
      check(/^(base|motif)\.(png|webp|jpg)$/.test(name),'无效的网页附件。')
      return {name,mime:'image/'+path.extname(name).slice(1).replace('jpg','jpeg'),base64:fs.readFileSync(f).toString('base64')}
    })
    return post({variant:args.variant,autoDownload:args.autoDownload,prompt:args.input,files},args)
  }
  return {preflight,execute,stop,connected}
}
async function status(checkLogin){
  const dir=prepare(),link=create(secret())
  try{
    if(checkLogin){
      await link.preflight()
      await new Promise(r=>setTimeout(r,200))
      return {type:'chromeStatus',dir,connected:true,signedIn:true}
    }
    return {type:'chromeStatus',dir,connected:await link.connected()}
  }catch(e){
    return {type:'chromeStatus',dir,connected:false,message:e.message}
  }finally{link.stop()}
}
module.exports={available,prepare,create,secret,port,status}
if(require.main===module)console.log(prepare())
