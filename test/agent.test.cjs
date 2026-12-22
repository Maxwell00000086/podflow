// Maxwell · local Agent protocol, independent of the user's working data.
'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto')
const {run}=require('../tools/agent.cjs')
function setup(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'Maxwell-qa-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  return {root,cli:(...args)=>run(root,args),job:(act,...args)=>run(root,[act,'test','--agent','Codex',...args])}
}
function fixture(root,p='04_成图/09/item.png'){
  const buf=Buffer.from('integrity test only')
  const image={id:'MX-009-A001',path:p,sha:crypto.createHash('sha256').update(buf).digest('hex')}
  fs.mkdirSync(path.join(root,'06_CSV'),{recursive:true})
  fs.mkdirSync(path.join(root,'04_成图','09'),{recursive:true})
  fs.writeFileSync(path.join(root,'04_成图','09','item.png'),buf)
  fs.writeFileSync(path.join(root,'06_CSV','Maxwell-gallery.json'),JSON.stringify({schema:1,images:[image]}))
}
test('Maxwell 入口可发现，纯源码不会假称已安装',t=>{
  const {root,cli}=setup(t)
  assert.equal(cli('info').desktop,null)
  assert.match(cli('info').notice,/Maxwell POD Studio/)
  assert.deepEqual(fs.readdirSync(root),[])
  fs.writeFileSync(path.join(root,'Maxwell POD Studio.exe'),'')
  fs.mkdirSync(path.join(root,'app'))
  fs.writeFileSync(path.join(root,'app/index.html'),'')
  assert.equal(cli('info').desktop,'Maxwell POD Studio.exe')
})
test('Codex 已完成步骤只能前进，阻塞后恢复，结束后不再覆写',t=>{
  const {cli,job}=setup(t)
  job('start','--title','示例','--total','3')
  assert.throws(()=>job('start','--title','test','--total','3'))
  assert.throws(()=>cli('progress','test','--agent','Other','--done','1','--note','wrong'))
  job('progress','--done','1','--note','环节一')
  for(const n of ['0','4','-3','1.5'])assert.throws(()=>job('progress','--done',n,'--note','x'))
  job('block','--note','等待')
  assert.throws(()=>job('finish'))
  job('resume')
  assert.equal(job('finish').done,3)
  assert.throws(()=>job('fail','--note','x'))
  assert.equal(cli('show','test').history.length,5)
})
test('其他 Agent 可认领桌面需求，保留原文，拒绝重复认领',t=>{
  const {root,cli}=setup(t)
  fs.mkdirSync(path.join(root,'.maxwell','jobs'),{recursive:true})
  const j={schema:1,id:'todo',title:'需求',brief:'只做文字',total:1,done:0,note:'只做文字',history:[],images:[],status:'queued'}
  fs.writeFileSync(path.join(root,'.maxwell','jobs','todo.json'),JSON.stringify(j))
  cli('claim','todo','--agent','LocalAgent','--total','2')
  assert.equal(cli('show','todo').brief,'只做文字')
  assert.throws(()=>cli('claim','todo','--agent','Codex'))
  assert.equal(cli('fail','todo','--agent','LocalAgent','--note','原因').status,'failed')
})
test('同一任务去重，实际文件须通过内容校验，失败不覆盖之前记录',t=>{
  const {root,cli,job}=setup(t)
  job('start','--title','QA','--total','2')
  const args=['--image','MX-009-A001']
  assert.throws(()=>job('finish',...args))
  fixture(root)
  assert.equal(job('progress','--note','ok','--done','1',...args,...args).images.length,1)
  fs.appendFileSync(path.join(root,'04_成图','09','item.png'),'modified')
  assert.throws(()=>job('finish',...args))
  assert.equal(cli('show','test').done,1)
})
test('排除目录外引用、非法 ID、锁冲突和损坏的任务',t=>{
  const {root,cli,job}=setup(t)
  for(const id of ['..','a/b','C:','con','x.json'])assert.throws(()=>cli('show',id))
  job('start','--title','QA','--total','2')
  fixture(root,'04_成图/../test.png')
  assert.throws(()=>job('finish','--image','MX-009-A001'))
  const folder=path.join(root,'.maxwell','jobs')
  fs.writeFileSync(path.join(folder,'broken.json'),'{')
  assert.deepEqual(cli('info').problems,['broken.json'])
  fs.writeFileSync(path.join(folder,'test.json.lock'),'')
  assert.throws(()=>job('finish'))
  assert.equal(cli('show','test').status,'running')
})
test('Maxwell 样式、作者、核心脚本及旧工作区的兼容标识',()=>{
  const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8')
  assert.equal(JSON.parse(read('package.json')).author,'Maxwell')
  assert.match(read('index.html'),/<html[^>]+class="Maxwell-studio"/)
  const css=read('src/studio.css')
  assert.doesNotMatch(css,/Maxwell-Maxwell-|--(?!Maxwell-)[a-zA-Z]/)
  for(const [,cls] of css.matchAll(/\.([A-Za-z][\w-]*)/g))assert.match(cls,/^Maxwell-/)
  for(const file of ['agents.js','studio.js','designer.js','core.js','catalog.js','personal.js','archive.js']){
    const js=read('src/'+file)
    assert.match(js,/^\/\* Maxwell /)
    assert.doesNotMatch(js,/class="(?!Maxwell-|\$)[a-zA-Z]/)
  }
  assert.match(read('src/studio.js'),/indexedDB.open\('maxwell-pod-v1-'/)
  assert.match(read('desktop/Studio.cs'),/studio.maxwell.test/)
})
