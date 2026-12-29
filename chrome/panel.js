// PODFLOW · Maxwell · MIT · a visible Chrome tab owns the connection while in use.
'use strict'
const nodeURL='http://127.0.0.1:38417/podflow'
const protocol=3
const instance=crypto.randomUUID(),active=new Map()
const statusLine=document.querySelector('#state'),jobs=document.querySelector('#jobs')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const utf8=new TextEncoder()
const key=crypto.subtle.importKey('raw',utf8.encode(PODFLOW_PAIR),{name:'HMAC',hash:'SHA-256'},false,['sign'])
async function sign(text){
  const bytes=await crypto.subtle.sign('HMAC',await key,utf8.encode(text))
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
}
async function send(op,id,more={}){
  const token=crypto.randomUUID(),body=JSON.stringify({op,id,instance,protocol,...more})
  const response=await fetch(nodeURL,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
    headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(op==='image'?65000:op==='poll'?26000:9000),
    body:JSON.stringify({token,body,signature:await sign('ask:'+token+body)})})
  if(!response.ok)throw Error('pair')
  const data=await response.json()
  if(data.signature!==await sign('reply:'+token+data.result))throw Error('pair')
  const value=JSON.parse(data.result)
  if(value.stop)throw Error('closed')
  return value
}
function card(){
  const section=document.createElement('section')
  const label=document.createElement('strong'),file=document.createElement('input')
  file.type='file';file.accept='image/png,image/jpeg';file.hidden=true
  section.append(label,file);jobs.prepend(section)
  return {section,label,file}
}
function check(value){if(!value)throw Error('mismatch')}
async function start(id){
  const t=card()
  active.set(id,t)
  const note=msg=>{t.label.textContent=msg}
  const alive=()=>{if(t.canceled||Date.now()-t.start>890000)throw Error('closed')}
  async function call(func,...args){
    alive()
    const target=t.documentId?{tabId:t.tab,documentIds:[t.documentId]}:{tabId:t.tab}
    const [out]=await chrome.scripting.executeScript({target,func,args})
    if(!t.documentId)t.documentId=out.documentId
    return out.result
  }
  async function closeOwned(){
    if(!t.tab||!t.documentId)return false
    try{
      const state=await action(t.probe?'ready':'release',t.params)
      if(state!==(t.probe?'ready':'close'))return false
      await chrome.tabs.remove(t.tab)
      return true
    }catch{}
    return false
  }
  function action(name,info=null){return call(podflowPage,name,info,'https://chatgpt.com')}
  async function until(name,info,success,seconds){
    const begin=Date.now()
    while(Date.now()-begin<seconds*1000){
      const val=await action(name,info)
      if(val===success)return
      if(val!=='wait')throw Error(val||'layout')
      await wait(600)
    }
    throw Error(name==='ready'?'layout':name==='result'?'timeout':'upload')
  }
  let success=false
  try{
    t.start=Date.now()
    const job=await send('job',id)
    t.probe=!!job.probe
    const name=t.probe?'检查 ChatGPT 登录状态':'第 '+job.variant+' 张'
    note(name+' · 正在打开新对话')
    const tab=await chrome.tabs.create({url:'https://chatgpt.com/',active:!t.probe})
    t.tab=tab.id
    for(let i=0;i<100;i++){
      alive()
      const info=await chrome.tabs.get(t.tab)
      if(info.status==='complete'&&info.url?.startsWith('https://chatgpt.com/'))break
      if(i===99)throw Error('login')
      await wait(350)
    }
    // Work profiles land on a dot. Select New chat once, without seeing any dot messages.
    for(let i=0;i<40;i++){
      const next=await action('newChat')
      if(next==='switched'||next==='continue')break
      if(i===39)throw Error('layout')
      await wait(400)
    }
    await until('ready',null,'ready',35)
    if(t.probe){
      await closeOwned()
      await send('ready',id)
      success=true;return
    }
    await send('opened',id)
    note(name+' · 正在准备附件')
    check(await action('compose',{files:job.files})==='attached')
    const params=t.params={prompt:job.prompt,count:job.files.length}
    await wait(700)
    await until('type',params,'typed',100)
    await wait(900)
    await until('send',params,'sent',95)
    await send('sent',id)
    note(name+' · 已提交，请留在原对话')
    await until('result',params,'image',830)
    await wait(950)
    await until('bind',params,'image',25)
    note(name+(job.autoDownload?' · 正在自动下载原图':' · 请点击原图的下载按钮'))
    const method=await call(observeDownload,job.autoDownload)
    if(method==='mismatch')throw Error(method)
    const downloading=Date.now()
    if(method==='button'){
      let step='download'
      while(true){
        if(Date.now()-downloading>20000)throw Error('download')
        const state=await action(step,params)
        if(state==='clicked')break
        if(state==='viewer')step='viewer'
        else if(state!=='wait')throw Error(state)
        await wait(450)
      }
    }
    let notified=false
    while(true){
      const saved=await call(receiveDownload)
      if(saved.error)throw Error('mismatch')
      let base64=saved.bytes
      if(job.autoDownload&&!base64&&Date.now()-downloading>50000)throw Error('download')
      if(!base64&&t.file.files.length){
        const f=t.file.files[0]
        t.file.value=''
        if(f.size>25*1024*1024){note(name+' · 请选择 25 MB 以内的 PNG 或 JPEG');continue}
        base64=await new Promise((resolve,reject)=>{
          const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(f)
        })
      }
      if(base64){
        check(await action('accept',params)==='image')
        note(name+' · 正在核验文件')
        const answer=await send('image',id,{base64})
        if(answer.saved)break
        if(job.autoDownload)throw Error('download')
        note(name+' · 文件无效，请重新选择刚下载的原图')
      }
      if(!job.autoDownload&&!notified){
        await send('waiting',id)
        note(name+' · 请在任务页下载。若未自动收回，请在这里选择刚下载的原图')
        t.file.hidden=false;notified=true
      }
      await wait(1100)
    }
    const closed=await closeOwned()
    await send('closed',id,{closed})
    success=true
  }catch(e){
    const code=/^(login|layout|mismatch|timeout|closed|challenge|limit|upload|missing|download)$/.test(e.message)?e.message:'closed'
    if(t.probe)await closeOwned()
    try{await send('fail',id,{reason:code})}catch{}
    note('本张暂停，请回到 PODFLOW 核对任务进度。未自动重发。')
  }finally{
    if(t.documentId&&!t.probe){
      try{await chrome.scripting.executeScript({target:{tabId:t.tab,documentIds:[t.documentId]},func:clearBinding})}catch{}
    }
    t.file.hidden=true
    active.delete(id)
    if(success)t.section.remove()
  }
}
let untilTime=Date.now()+30*60000
document.querySelector('#connect').onclick=()=>{untilTime=Date.now()+30*60000}
async function poll(){
  if(!active.size&&Date.now()>untilTime){statusLine.textContent='已暂停，点击重新连接';return}
  try{
    const ans=await send('poll')
    if(ans.update){statusLine.textContent='请在 Chrome 扩展管理中重新加载 PODFLOW，再刷新连接页。';return}
    if(ans.other){statusLine.textContent='本批已有连接页，可关闭此页';return}
    statusLine.textContent='已连接 PODFLOW · '+ans.active.length+' 项待处理'
    untilTime=Date.now()+30*60000
    for(const [id,t] of active)if(!ans.active.includes(id))t.canceled=true
    for(const {id} of ans.list)if(!active.has(id))start(id)
    return true
  }catch(e){statusLine.textContent=e.message==='pair'?'连接校验失败，请重新加载扩展':'已就绪，等待桌面端提交网页任务'}
}
// While connected the desktop holds the poll until work arrives. Hidden-tab timers can be
// throttled for more than a minute, so no timer is needed between successful polls.
;(async()=>{while(true){if(!await poll())await wait(1400)}})()
