// PODFLOW · Maxwell · MIT · side-by-side desktop updates. Web content only
// selects a channel. No URLs, filesystem paths or commands come from the page.
'use strict'
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process')
const os=require('node:os'),crypto=require('node:crypto')
const {home,root,active,idle}=require('./runtime.cjs')
const origin='https://github.com/Maxwell00000086/podflow.git'
const semver=/^(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})$/
const sha=/^[a-f0-9]{40}$/
const slot=()=>crypto.randomBytes(8).toString('hex')
const must=(ok,msg)=>{if(!ok)throw Error(msg)}
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))
const write=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,2),{flag:'wx'})
function compare(a,b){
  must(semver.test(a)&&semver.test(b),'无法识别版本号。')
  const x=a.split('.'),y=b.split('.')
  return x[0]-y[0]||x[1]-y[1]||x[2]-y[2]
}
function select(refs,channel){
  must(['stable','beta'].includes(channel),'更新渠道无效。')
  const found=[]
  for(const line of refs.split(/\r?\n/)){
    const [id,ref]=line.split('\t')
    if(!sha.test(id)||!ref?.startsWith('refs/heads/'))continue
    const branch=ref.slice(11)
    if(channel==='stable'&&branch==='main')return {branch,commit:id}
    if(channel==='beta'&&branch.startsWith('beta/')&&semver.test(branch.slice(5)))found.push({branch,commit:id})
  }
  must(found.length,'没有找到这个渠道的发布分支。')
  return found.sort((a,b)=>compare(b.branch.slice(5),a.branch.slice(5)))[0]
}
function classify(local,remote){
  const diff=compare(remote.version,local.version)
  if(remote.podflowUpdate!==1)return diff<0?'older':'unsupported'
  const changing=local.channel&&remote.channel&&remote.channel!==local.channel
  if(diff<0&&!changing)return 'older'
  if(diff===0&&(local.commit===remote.commit||(!local.commit&&!changing)))return 'current'
  return 'available'
}
function env(){
  const copy={...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never',GIT_LFS_SKIP_SMUDGE:'1'}
  for(const k of Object.keys(copy))if(/^(?:GIT_(?:DIR|WORK_TREE|INDEX_FILE|CONFIG.*|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES)|(?:PODFLOW|MAXWELL)_SHOPIFY_.*|OPENAI_API_KEY|NODE_OPTIONS)$/i.test(k))delete copy[k]
  return copy
}
function cmd(dir,exe,args,msg,timeout=75000){
  const p=cp.spawnSync(exe,args,{cwd:dir,encoding:'utf8',windowsHide:true,timeout,env:env(),maxBuffer:4*1024*1024})
  if(p.error?.code==='ENOENT')throw Error('找不到 '+path.basename(exe)+'，请先安装后重启工作台。')
  if(p.error?.code==='ETIMEDOUT')throw Error('操作超时，旧版未被替换。请检查网络后重试。')
  must(!p.error&&p.status===0,msg)
  return p.stdout.trim()
}
function git(dir,args){
  const exe=process.platform==='win32'?['ProgramFiles','LOCALAPPDATA'].map(key=>path.join(process.env[key]||'',key==='LOCALAPPDATA'?'Programs':'','Git','cmd','git.exe')).find(f=>path.isAbsolute(f)&&fs.existsSync(f))||'git.exe':'git'
  return cmd(dir,exe,['-c','credential.interactive=false','-c','core.hooksPath=NUL','-c','protocol.file.allow=never',...args],
    '连接官方 GitHub 仓库失败，请检查网络、Git 和目录权限。')
}
// A disposable Git repository avoids touching local branches, unstaged work or ignored files.
function repository(run=git,url=origin){
  const fetch=(dir,remote)=>{
    run(dir,['init','--quiet'])
    run(dir,['fetch','--quiet','--no-tags','--depth=1',url,'refs/heads/'+remote.branch])
    must(run(dir,['rev-parse','FETCH_HEAD'])===remote.commit,'远端版本在检查后发生变化，请重新检查。')
    let pkg
    try{pkg=JSON.parse(run(dir,['show','FETCH_HEAD:package.json']))}catch{throw Error('无法读取发布信息。')}
    must(pkg.name==='podflow'&&semver.test(pkg.version),'官方发布信息不匹配。')
    return {version:pkg.version,podflowUpdate:pkg.podflowUpdate}
  }
  return {
    inspect(dir,channel){
      const remote=select(run(dir,['ls-remote','--heads',url,'refs/heads/main','refs/heads/beta/*']),channel)
      return {...remote,...fetch(dir,remote),channel}
    },
    checkout(dir,target){
      const pkg=fetch(dir,target)
      must(pkg.version===target.version&&pkg.podflowUpdate===1,'目标版本已经改变，请重新检查。')
      run(dir,['checkout','--quiet','--detach','FETCH_HEAD'])
      const tracked=run(dir,['ls-files','--stage'])
      must(!/^(?:120000|160000) /m.test(tracked),'发布内容含有不支持的链接。')
    }
  }
}
function safeDirectory(base,...parts){
  let dir=base
  for(const part of parts){
    dir=path.join(dir,part)
    if(!fs.existsSync(dir))fs.mkdirSync(dir)
    const s=fs.lstatSync(dir)
    must(s.isDirectory()&&!s.isSymbolicLink(),'更新目录必须是本机普通目录。')
  }
  return dir
}
function probe(channel,remote=repository()){
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'PODFLOW-ref-'))
  try{return remote.inspect(temp,channel)}
  finally{
    if(path.dirname(temp)===path.resolve(os.tmpdir())&&/^PODFLOW-ref-[a-z0-9]+$/i.test(path.basename(temp)))
      fs.rmSync(temp,{recursive:true,force:true,maxRetries:2})
  }
}
function localInfo(base,code){
  const version=read(path.join(code,'package.json')).version
  const current=active(base)
  if(current){
    must(current.dir===code&&version===current.info.version,'此窗口不是当前版本，请重新打开工作台。')
    return {version,commit:current.info.commit,channel:current.info.channel,backup:current.info.backup}
  }
  // The main branch is also distributed as a ZIP without Git metadata.
  let commit='',channel='stable'
  if(fs.existsSync(path.join(code,'.git'))){
    try{
      const head=git(code,['rev-parse','HEAD'])
      if(JSON.parse(git(code,['show','HEAD:package.json'])).version===version){
        commit=head
        if(git(code,['branch','--show-current']).startsWith('beta/'))channel='beta'
      }
    }catch{}
  }
  return {version,channel,commit}
}
function assertQuiet(base){
  for(const item of ['.podflow','.maxwell']){
    const dir=path.join(base,item)
    if(!fs.existsSync(dir))continue
    safeDirectory(base,item)
    must(!fs.existsSync(path.join(dir,'runs','active.lock')),'还有批次锁，请先等待任务结束或在 Agent 进度中恢复中断的批次。')
    const jobs=path.join(dir,'jobs')
    if(!fs.existsSync(jobs))continue
    safeDirectory(dir,'jobs')
    for(const f of fs.readdirSync(jobs)){
      must(!f.endsWith('.lock'),'工作记录正在写入，请稍后更新。')
      if(!f.endsWith('.json'))continue
      const file=path.join(jobs,f)
      must(!fs.lstatSync(file).isSymbolicLink()&&read(file).status!=='running','还有任务在执行，请先结束该任务再更新。')
    }
  }
}
function lock(base){
  const file=path.join(safeDirectory(base,'.local'),'podflow-update.lock')
  idle(base)
  if(fs.existsSync(file)){
    // A crashed updater can leave a dead PID. Preserve the marker for diagnosis.
    const pid=Number(fs.readFileSync(file,'utf8'))
    must(Number.isSafeInteger(pid)&&pid>0,'更新锁无效，请检查旧任务。')
    try{process.kill(pid,0);throw Error('已有更新任务。')}catch(e){if(e.code!=='ESRCH')throw e}
    fs.renameSync(file,file+'.stale-'+slot())
  }
  fs.writeFileSync(file,String(process.pid),{flag:'wx'})
  return ()=>fs.unlinkSync(file)
}
function digest(file){
  const hash=crypto.createHash('sha256'),fd=fs.openSync(file,'r'),buf=Buffer.alloc(256*1024)
  try{
    let length
    while((length=fs.readSync(fd,buf,0,buf.length,null)))hash.update(buf.subarray(0,length))
    return hash.digest('hex')
  }finally{fs.closeSync(fd)}
}
const saved=['.podflow','.maxwell','03_出图任务','04_成图','06_CSV','.local/originals','.local/podflow-active.json']
function inventory(base){
  const files=[]
  function visit(rel){
    const full=path.join(base,rel)
    if(!fs.existsSync(full))return
    const stat=fs.lstatSync(full)
    must(!stat.isSymbolicLink(),'工作记录包含目录链接，无法安全备份。请检查后重试。')
    if(stat.isDirectory())for(const name of fs.readdirSync(full))visit(path.join(rel,name))
    else{
      must(stat.isFile(),'工作记录中包含特殊文件，未进行更新。')
      files.push(rel)
    }
  }
  for(const name of saved)visit(name)
  const local=path.join(base,'.local')
  if(fs.existsSync(local))for(const name of fs.readdirSync(local))if(/\.json$/i.test(name)&&name!=='podflow-active.json')visit('.local/'+name)
  return files.sort()
}
function backup(base,location,source,local,target){
  const folder=safeDirectory(location,'maxwell','PODFLOW','Backups')
  const dest=fs.mkdtempSync(path.join(folder,new Date().toISOString().replace(/[:.]/g,'-')+'-'))
  const workspace=path.join(dest,'workspace.json')
  fs.copyFileSync(source,workspace,fs.constants.COPYFILE_EXCL)
  const db=read(workspace)
  must(db?.v===1&&[db.refs,db.products,db.others].every(Array.isArray),'工作区备份缺少数据，已停止更新。')
  const hash=digest(source)
  must(hash===digest(workspace),'本地工作区备份校验失败。')
  const files=[]
  for(const rel of inventory(base)){
    const from=path.join(base,rel),to=path.join(dest,'files',rel)
    fs.mkdirSync(path.dirname(to),{recursive:true})
    fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL)
    const fileHash=digest(from)
    must(digest(to)===fileHash,'有文件在备份时发生变化，请稍后重试。')
    files.push({rel,sha256:fileHash})
  }
  write(path.join(dest,'manifest.json'),{schema:1,local,target,workspace:hash,files})
  return {dest,hash,files}
}
function verifyBackup(base,copy){
  assertQuiet(base)
  const list=inventory(base)
  must(list.length===copy.files.length&&list.every((rel,i)=>rel===copy.files[i].rel&&digest(path.join(base,rel))===copy.files[i].sha256),
   '更新期间工作记录有变化，已保留原版本。请重新检查。')
}

function build(dir,report){
  const pwsh=require('./providers.cjs').find('pwsh')
  must(pwsh,'缺少 PowerShell 7，请先安装再更新。')
  report('test','正在新目录运行自动化测试')
  const tests=fs.readdirSync(path.join(dir,'test')).filter(f=>f.endsWith('.test.cjs')).map(f=>'test/'+f)
  must(tests.length,'新版本未提供测试。')
  cmd(dir,process.execPath,['--test',...tests],'新版本自测未通过，已保留当前版本。',240000)
  report('build','正在构建 Windows 桌面工作台')
  cmd(dir,pwsh.exe,['-NoProfile','-NonInteractive','-File',path.join(dir,'desktop','build.ps1')],
    '新版本构建失败，请检查 PowerShell 7、NuGet 网络和磁盘空间。',240000)
}
async function launch(exe,dir,expected){
  const child=cp.spawn(exe,['--podflow-stage'],{cwd:path.dirname(exe),detached:true,windowsHide:false,stdio:'ignore'})
  let failed=false
  child.on('error',()=>{failed=true})
  child.unref()
  const deadline=Date.now()+60000
  const proof=path.join(dir,'.local','podflow-ready.json')
  while(Date.now()<deadline){
    must(!failed&&child.exitCode===null,'新窗口未成功启动，已保留原版本。')
    if(fs.existsSync(proof)){
      const state=read(proof)
      must(state.pid===child.pid&&state.digest===expected,'新窗口的工作区内容不一致，已取消切换。')
      return ()=>!failed&&child.exitCode===null&&child.signalCode===null
    }
    await new Promise(resolve=>setTimeout(resolve,200))
  }
  throw Error('新窗口未能及时读取工作区，已取消切换。')
}
function activate(base,next){
  const marker=path.join(base,'.local','podflow-active.json')
  const temp=marker+'.'+slot()+'.tmp'
  write(temp,next)
  fs.renameSync(temp,marker)
}
// Commit just the launch pointer. Until the replacement acknowledges the
// complete workspace the old executable, sources and data remain in service.
async function install({base,code,location,source,channel,expected,remote=repository(),compile=build,start=launch,report=()=>{}}){
  const release=lock(base)
  let dir,copy,switched=false
  try{
    assertQuiet(base)
    const local=localInfo(base,code)
    const target=probe(channel,remote)
    must(sha.test(expected)&&target.commit===expected,'远端已变化，请重新检查版本。')
    must(classify(local,target)==='available','该版本不可安装，请重新检查。')
    report('backup','正在备份全部工作区、任务、图片与清单')
    copy=backup(base,location,source,local,target)
    report('pull','备份已校验，正在拉取 '+target.branch,copy.dest)
    const id=slot(),parent=safeDirectory(base,'.local','releases')
    dir=path.join(parent,id)
    fs.mkdirSync(dir)
    remote.checkout(dir,target)
    compile(dir,report)
    const exe=path.join(dir,'dist','PODFLOW-'+target.version,'PODFLOW.exe')
    must(fs.existsSync(exe)&&fs.existsSync(path.join(path.dirname(exe),'app','index.html')),'新版缺少桌面程序或页面。')
    report('verify','正在验证新窗口和工作区')
    const alive=await start(exe,dir,copy.hash)
    verifyBackup(base,copy)
    if(alive)must(alive(),'新窗口提前关闭，继续使用原版本。')
    const next={slot:id,version:target.version,channel,branch:target.branch,commit:expected,backup:copy.dest}
    activate(base,next)
    switched=true
    return next
  }catch(e){
    if(copy)e.backup=copy.dest
    throw e
  }finally{
    if(!switched&&dir&&fs.existsSync(dir)){
      try{fs.writeFileSync(path.join(dir,'cancelled'),'1',{flag:'wx'})}catch{}
    }
    try{release()}catch(e){if(!switched)throw e}
  }
}
function safeError(error){
  if(error.code==='ENOSPC')return '可用空间不足，未切换版本。'
  if(error.code==='EEXIST')return '已有更新正在进行，请稍后重试。'
  if(error.code)return '无法读取或写入本地文件，请检查目录权限、文件占用和磁盘空间。'
  return /^[\u4e00-\u9fff]/.test(error.message)?error.message.slice(0,180):'更新检查失败，请检查网络或本地数据文件。'
}
module.exports={select,compare,classify,repository,probe,localInfo,inventory,assertQuiet,install,build,launch,digest,lock,safeError}
if(require.main===module){
  const [op,channel,expected,token]=process.argv.slice(2)
  const emit=msg=>process.stdout.write(JSON.stringify({type:'podflowUpdate',...msg})+'\n')
  ;(async()=>{
    must(['stable','beta'].includes(channel),'更新渠道无效。')
    const current=localInfo(root,home)
    if(op==='check'){
      const remote=probe(channel)
      return emit({phase:'checked',channel,current,remote,status:classify(current,remote),earlier:compare(remote.version,current.version)<0})
    }
    must(op==='apply'&&sha.test(expected)&&/^[a-f0-9]{32}$/.test(token),'无效的更新请求。')
    const source=path.join(root,'.local','workspace-'+token+'.tmp')
    const next=await install({base:root,code:home,location:process.env.LOCALAPPDATA,source,channel,expected,
      report:(phase,message,backup)=>emit({phase,message,backup})})
    emit({phase:'installed',version:next.version,backup:next.backup})
  })().catch(e=>{emit({phase:'error',message:safeError(e),backup:e.backup});process.exitCode=1})
}
