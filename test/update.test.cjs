// PODFLOW · Maxwell · MIT · no network, user workspaces or real updates.
'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {select,compare,classify,repository,install,digest,lock,localInfo}=require('../tools/update.cjs')
const {active,workspace,idle}=require('../tools/runtime.cjs')
const {run}=require('../tools/agent.cjs')
const a='a'.repeat(40),b='b'.repeat(40),c='c'.repeat(40)
function put(file,content){
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,typeof content==='string'?content:JSON.stringify(content))
}
const job=status=>({schema:1,id:'demo',images:[],history:[],done:status==='done'?1:0,total:1,status})
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'podflow-release-'))
  t.after(()=>{if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('podflow-release-'))fs.rmSync(dir,{recursive:true,force:true})})
  const base=path.join(dir,'原有工作台'),source=path.join(dir,'workspace.tmp')
  const state={v:1,refs:[{name:'白模😁',data:'大图'.repeat(280000)}],products:[{sku:'QA-1'}],others:[{name:'另一个空间'}]}
  put(source,state)
  put(path.join(base,'package.json'),{version:'0.13.0'})
  const data=['.maxwell/jobs/demo.json','.maxwell/flows/main/inbox/demo.job','.maxwell/runs/a/task.txt',
    '.maxwell/patterns/main/alpha.u8','.local/originals/05.jpg','.local/blank-records.json',
    '03_出图任务/a.csv','04_成图/Agent/b.png','06_CSV/gallery.json']
  for(const key of data)put(path.join(base,key),key.endsWith('.json')?job('done'):'fixture only')
  put(path.join(base,'src','personal.txt'),'private changes')
  const target={branch:'beta/0.13.1',channel:'beta',version:'0.13.1',commit:b,podflowUpdate:1}
  const remote={
    inspect:()=>target,
    checkout:dir=>put(path.join(dir,'package.json'),{name:'podflow',version:target.version})
  }
  const options={base,code:base,location:dir,source,channel:'beta',expected:b,remote,
    compile(dir){
      const bin=path.join(dir,'dist','PODFLOW-'+target.version)
      put(path.join(bin,'PODFLOW.exe'),'fixture');put(path.join(bin,'app','index.html'),'ready')
    },
    async start(exe,dir,hash){
      assert.equal(digest(source),hash)
      assert.ok(fs.existsSync(exe))
      assert.equal(workspace(dir),base)
    }
  }
  return {base,options,data,source,target,remote}
}
test('主线源码包默认检查正式版，桌面保留用户已选的测试渠道',async t=>{
  const {base}=fixture(t)
  assert.equal(localInfo(base,base).channel,'stable')
  const script=fs.readFileSync(path.join(__dirname,'../src/updates.js'),'utf8')
  for(const [previous,mode] of [[null,'stable'],['beta','beta'],['stable','stable'],['invalid','stable']]){
    const requests=[]
    const webview={addEventListener(){},postMessage:m=>requests.push([m.op,m.mode])}
    const api=require('node:vm').runInNewContext(script+'\nPODFLOWUpdates',{
      location:{origin:'https://studio.maxwell.test',hash:''},window:{chrome:{webview}},
      localStorage:{getItem:()=>previous,setItem(){}},dialog:{open:true,addEventListener(){}},
      document:{querySelectorAll:()=>[]},$:()=>({replaceChildren(){},classList:{toggle(){}}}),ic:()=>'',pop(){}
    })
    await api.init()
    assert.equal(requests.length,0)
    api.open()
    assert.deepEqual(requests,[['checkUpdate',mode]])
  }
})
test('仅官方 main 与数字测试分支入选，版本按数值排序',()=>{
  const refs=[a+'\trefs/heads/main',a+'\trefs/heads/beta/0.9.0',b+'\trefs/heads/beta/0.12.10',
    a+'\trefs/heads/beta/0.12.2',c+'\trefs/heads/beta/1.0.0/extra',c+'\trefs/tags/beta/4.0.0'].join('\n')
  assert.equal(select(refs,'beta').commit,b)
  assert.equal(select(refs,'stable').commit,a)
  assert.throws(()=>select(refs,'refs/heads/main'))
  assert.throws(()=>select('','beta'))
  assert.ok(compare('1.0.0','0.98.66')>0)
  assert.throws(()=>compare('1.2/3','1.2.3'))
})
test('旧版、无协议与相同提交不触发重装，支持同版本不同已知提交',()=>{
  const current={version:'0.13.0',commit:a,podflowUpdate:1}
  assert.equal(classify(current,current),'current')
  assert.equal(classify(current,{version:'0.8.0'}),'older')
  assert.equal(classify(current,{version:'0.14.0'}),'unsupported')
  assert.equal(classify(current,{...current,commit:b}),'available')
  const beta={...current,channel:'beta',version:'0.14.0'}
  assert.equal(classify(beta,{...current,channel:'stable'}),'available')
  assert.equal(classify(beta,{...current,channel:'beta'}),'older')
})
test('重新核验远端提交，检查与拉取之间被替换的分支不能构建',()=>{
  const repo=repository((dir,args)=>args[0]==='rev-parse'?b:'')
  assert.throws(()=>repo.checkout('unused',{branch:'main',commit:a}),/远端版本/)
})
test('两次切换继续访问同一份工作区，备份可核对，用户文件与初始源码不变',async t=>{
  const {base,options,data,source,target}=fixture(t),steps=[]
  const next=await install({...options,report:p=>steps.push(p)})
  assert.deepEqual(steps,['backup','pull','verify'])
  assert.equal(active(base).info.commit,b)
  assert.equal(digest(path.join(next.backup,'workspace.json')),digest(source))
  const manifest=JSON.parse(fs.readFileSync(path.join(next.backup,'manifest.json'),'utf8'))
  assert.equal(manifest.files.length,data.length)
  for(const f of data)assert.equal(digest(path.join(next.backup,'files',f)),digest(path.join(base,f)))
  assert.equal(fs.readFileSync(path.join(base,'src','personal.txt'),'utf8'),'private changes')
  assert.equal(run(base,['info']).jobs.length,0)
  assert.equal(run(base,['show','demo']).status,'done')
  Object.assign(target,{branch:'main',channel:'stable',version:'0.14.0',commit:c})
  const before=active(base)
  await install({...options,code:before.dir,channel:'stable',expected:c})
  assert.equal(active(base).info.commit,c);assert.ok(fs.existsSync(before.exe))
  assert.equal(workspace(active(base).dir),base)
  assert.equal(run(base,['show','demo']).status,'done')
})
test('任务执行中或已有更新锁时不切换，不允许 Agent 与备份并发写入',async t=>{
  const {base,options}=fixture(t)
  put(path.join(base,'.maxwell','jobs','demo.json'),job('running'))
  await assert.rejects(install(options),/任务在执行/)
  const unlock=lock(base)
  try{
    assert.throws(()=>run(base,['start','other','--agent','QA','--title','test','--total','1']),/正在备份/)
    await assert.rejects(install(options),/正在备份/)
    assert.equal(run(base,['show','demo']).status,'running')
  }finally{unlock()}
  idle(base)
  assert.equal(active(base),null)
})
for(const fault of ['断网','远端改变','备份无效','构建失败','新窗口未读回数据','新窗口意外退出','中途写入']){
  test('升级中止保留旧入口和原图 · '+fault,async t=>{
    const {base,options,target,source}=fixture(t)
    await install(options)
    const first=active(base),previous=first.exe,original=digest(path.join(base,'04_成图/Agent/b.png'))
    Object.assign(options,{code:first.dir,expected:c})
    Object.assign(target,{version:'0.14.0',commit:c})
    if(fault==='断网')options.remote.inspect=()=>{throw Error('offline')}
    if(fault==='远端改变')target.commit=a
    if(fault==='备份无效')put(source,'{}')
    if(fault==='构建失败')options.compile=()=>{throw Error('build')}
    if(fault==='新窗口未读回数据')options.start=async()=>{throw Error('mismatch')}
    if(fault==='新窗口意外退出')options.start=async()=>()=>false
    if(fault==='中途写入')options.start=async()=>put(path.join(base,'06_CSV/new.csv'),'new')
    await assert.rejects(install(options))
    assert.equal(active(base).exe,previous)
    assert.equal(digest(path.join(base,'04_成图/Agent/b.png')),original)
    assert.equal(fs.existsSync(path.join(base,'.local','podflow-update.lock')),false)
  })
}
