#!/usr/bin/env node
// PODFLOW · Maxwell · MIT · local task protocol. One atomic record per job, no server or login.
'use strict'
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto')
const key=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/
const states=['queued','running','blocked','done','failed']
function check(ok,message){if(!ok)throw Error(message)}
function validId(id){
  check(typeof id==='string'&&key.test(id)&&!/^(nul|prn|con|aux|com\d|lpt\d)$/i.test(id),'任务 ID 请使用英文字母、数字、下划线或短横线，最多 63 位')
  return id
}
function line(s,max,field){
  check(typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(s),field+' 需要 1 至 '+max+' 个有效字符')
  return s.trim()
}
function count(v,min=0){
  check(/^(0|[1-9]\d{0,5})$/.test(String(v))&&+v>=min,'进度必须是 '+min+' 至 999999 的整数')
  return Number(v)
}
// PODFLOW · preserve the existing per-repository job history when upgrading.
const store=root=>fs.existsSync(path.join(root,'.maxwell'))&&!fs.existsSync(path.join(root,'.podflow'))?'.maxwell':'.podflow'
function filesAt(root,parts){
  let f=path.resolve(root)
  for(const name of parts){
    f=path.join(f,name)
    const st=fs.lstatSync(f,{throwIfNoEntry:false})
    check(!st?.isSymbolicLink(),'不读取符号链接或目录联接')
  }
  return f
}
function json(file){
  check(fs.statSync(file).size<=4*1024*1024,'状态数据过大')
  return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
}
function readTask(file){
  const j=json(file)
  check(j.schema===1&&validId(j.id)+'.json'===path.basename(file)&&states.includes(j.status)&&Array.isArray(j.images)&&Array.isArray(j.history),'任务格式不正确')
  check(count(j.done)<=count(j.total,1),'非法进度')
  return j
}
function gallery(root){
  const file=filesAt(root,['06_CSV','PODFLOW-gallery.json'])
  if(!fs.existsSync(file))return []
  const g=json(file)
  check(g.schema===1&&Array.isArray(g.images),'请刷新图片清单')
  return g.images
}
function verified(root,id){
  const entry=gallery(root).find(i=>i.id===id)
  check(entry,'清单没有该图片，请先运行 工具/刷新图片清单.ps1')
  const parts=entry.path.replaceAll('\\','/').split('/')
  check(parts[0]==='04_成图'&&parts.every(n=>n&&n!=='.'&&n!=='..'&&!/[:<>"|?*]/.test(n)&&!/[. ]$/.test(n))&&/\.(png|jpe?g|webp)$/i.test(entry.path),'图片路径不正确')
  const img=filesAt(root,parts)
  check(fs.statSync(img).isFile()&&crypto.createHash('sha256').update(fs.readFileSync(img)).digest('hex')===String(entry.sha).toLowerCase(),'图片已变更，请重新核验清单')
  return entry
}
function info(root,filters){
  const jobs=[],problems=[]
  // PODFLOW · startup is discovery only. Open just the selected product's job markers.
  if(filters.length){
    const [a,space,b,scope]=filters
    check(filters.length===4&&a==='--space'&&/^(main|[a-f0-9-]{36})$/.test(space)&&
      (b==='--spu'&&/^(?:MX|PODFLOW)-\d+-D\d+$/.test(scope)||b==='--ref'&&/^(?:MX|PODFLOW)-\d+$/.test(scope)),
      '请使用 info --space 工作区ID --spu 商品编号 或 --ref 素材编号')
    const index=filesAt(root,[store(root),'flows',space,scope])
    for(const f of fs.existsSync(index)?fs.readdirSync(index):[]){
      if(!/^[\w-]+\.job$/.test(f))continue
      const name=f.slice(0,-4)+'.json'
      try{
        const j=readTask(filesAt(root,[store(root),'jobs',name]))
        if(j.space!==space||(j.spu||j.context)!==scope)continue
        const {id,title,agent,status,done,total,updated,images,batch,variant,duplicate,workers,round}=j
        jobs.push({id,title,agent,status,done,total,updated,images,batch,variant,duplicate,workers,round})
      }catch{problems.push(name)}
    }
  }
  jobs.sort((a,b)=>String(b.updated).localeCompare(String(a.updated)))
  const managed=require('./runtime.cjs').active(root)
  const available=managed?path.relative(root,managed.exe).split(path.sep).join('/'):['dist/PODFLOW-0.15.0/PODFLOW.exe','PODFLOW.exe'].find(f=>fs.existsSync(path.join(root,f))&&fs.existsSync(path.join(root,path.dirname(f),'app/index.html')))
  return {project:'PODFLOW',desktop:available||null,notice:available?'已找到 PODFLOW 独立桌面版。打开「Agent 进度」查看任务和生产图片。':'PODFLOW 提供独立桌面版，当前副本需要先在 Windows 构建。',
    launch:'pwsh -NoProfile -File tools/open-studio.ps1 -Agents',guide:'docs/Agent接入.md',
    jobs,problems,images:[...new Set(jobs.flatMap(j=>j.images))]}
}
function run(root,argv,output){
  const [action='info',id,...args]=argv
  if(action==='info')return info(root,argv.slice(1))
  if(action==='images')return gallery(root)
  validId(id)
  const folder=filesAt(root,[store(root),'jobs'])
  const target=filesAt(folder,[id+'.json'])
  if(action==='show')return readTask(target)
  require('./runtime.cjs').idle(root)
  check(['start','claim','progress','block','resume','finish','fail'].includes(action)||action==='audit'&&output?.vision,'请使用 info、images、show、start、claim、progress、block、resume、finish、fail')
  const opts={image:[]}
  for(let i=0;i<args.length;i+=2){
    const flag=args[i],v=args[i+1]
    check(/^--(agent|title|total|done|note|image|space|spu|ref)$/.test(flag)&&v!==undefined&&!v.startsWith('--'),'请检查参数 '+flag)
    const k=flag.slice(2)
    if(k==='image')opts.image.push(v)
    else{check(!(k in opts),'参数重复 '+flag);opts[k]=v}
  }
  const scoped=opts.space||opts.spu||opts.ref
  if(scoped){
    check(action==='start'&&/^(main|[0-9a-f-]{36})$/.test(opts.space)&&(!opts.ref||/^(?:MX|PODFLOW)-\d+$/.test(opts.ref))&&(!opts.spu||/^(?:MX|PODFLOW)-\d+-D\d+$/.test(opts.spu))&&(!opts.spu||!opts.ref||opts.spu.startsWith(opts.ref+'-')),'请用 start 指定正确的 --space 和 --ref 或 --spu。')
  }
  const agent=line(opts.agent,50,'--agent')
  fs.mkdirSync(folder,{recursive:true})
  const lock=target+'.lock',tmp=target+'.'+crypto.randomUUID()+'.tmp'
  let fd
  try{fd=fs.openSync(lock,'wx')}catch(e){if(e.code==='EEXIST')throw Error('任务正在写入，请稍后重试');throw e}
  try{
    const now=new Date().toISOString()
    let j
    if(action==='start'){
      check(!fs.existsSync(target),'任务 ID 已存在，请用 show 检查')
      j={schema:1,id,title:line(opts.title,120,'--title'),status:'running',agent,done:0,total:count(opts.total,1),created:now,history:[],images:[]}
    }else{
      j=readTask(target)
      check(!opts.title,'已有任务不能重新命名')
      if(action==='audit'){
        check(j.status==='done'&&j.vision==='pending'&&j.images.length===1&&j.images[0]===output.imageId&&j.agent===agent,'视觉审核任务不匹配。')
        check(!opts.done&&!opts.total&&!scoped&&!opts.image.length&&['ok','reject','check','error'].includes(output.vision),'审核状态不正确。')
      }else if(action==='claim'){
        check(j.status==='queued','任务已被认领或已关闭')
        j.agent=agent;j.status='running'
        if(opts.total!==undefined)j.total=count(opts.total,1)
      }else{
        check(agent===j.agent,'请由原执行者更新此任务')
        check(!opts.total,'任务总数在开始或认领时填写')
        check(j.status==='running'||(j.status==='blocked'&&['resume','fail'].includes(action)),'状态不允许这次操作')
        if(action==='resume')check(j.status==='blocked','任务没有阻塞')
      }
    }
    if(opts.done!==undefined){
      const next=count(opts.done)
      check(next>=j.done&&next<=j.total,'进度不能倒退或超过总数')
      j.done=next
    }
    for(const item of opts.image){
      verified(root,line(item,180,'--image'))
      if(!j.images.includes(item))j.images.push(item)
    }
    if(action==='finish'){check(!opts.done||j.done===j.total,'完成时进度须为总数');j.done=j.total;j.status='done'}
    if(action==='block'||action==='fail')j.status=action==='block'?'blocked':'failed'
    if(action==='resume')j.status='running'
    if(scoped)Object.assign(j,{space:opts.space,spu:opts.spu||'',context:opts.ref||opts.spu?.split('-').slice(0,2).join('-')||''})
    j.note=line(opts.note??({start:'开始执行',claim:'已认领',resume:'继续执行',finish:'已完成'})[action],500,'--note')
    if(output)for(const k of ['stage','source','parent','result','prompt','mode','provider','sourceHash','attempt','associated','batch','variant','duplicate','model','speed','workers','round','recipe','session','sketch','warning','vision','report','reviewThread','reviewTime','drawThread','mapping','geometry','cacheHit','printId','printHash','artHash','shape','scanThread']){
      if(typeof output[k]==='string')j[k]=output[k]
    }
    j.updated=now
    j.history=[...j.history,{at:now,status:j.status,done:j.done,note:j.note}].slice(-40)
    const out=JSON.stringify(j,null,2)+'\n'
    check(Buffer.byteLength(out)<=256*1024,'单项记录过大，请分批执行')
    fs.writeFileSync(tmp,out,{flag:'wx'})
    fs.renameSync(tmp,target)
    if(scoped){
      const parts=[store(root),'flows',j.space,j.spu||j.context||'inbox']
      fs.mkdirSync(filesAt(root,parts),{recursive:true})
      fs.writeFileSync(filesAt(root,[...parts,id+'.job']),'')
    }
    return {id,status:j.status,done:j.done,total:j.total,note:j.note,images:j.images,batch:j.batch,variant:j.variant,duplicate:j.duplicate}
  }finally{
    fs.closeSync(fd)
    try{fs.unlinkSync(tmp)}catch(e){if(e.code!=='ENOENT')throw e}
    fs.unlinkSync(lock)
  }
}
module.exports={store,run,verified,filesAt,validId,check}
if(require.main===module){
  try{
    const {root,home,active}=require('./runtime.cjs'),release=active(root)
    const command=release&&release.dir!==home?require(path.join(release.dir,'tools','agent.cjs')).run:run
    console.log(JSON.stringify(command(root,process.argv.slice(2)),null,2))
  }
  catch(e){console.error(e.message);process.exitCode=1}
}
