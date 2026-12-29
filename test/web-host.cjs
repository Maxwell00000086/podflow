// PODFLOW · Maxwell · MIT · only drive the browser compiled with CHECK_BUILD, no external network.
'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const base=path.resolve(process.argv[2]||'')
assert.match(path.basename(base),/^desktop-check-[a-f0-9]{32}$/)
assert.equal(path.dirname(base),path.resolve('.local'))
const exe=path.join(base,'PODFLOW.Web.exe')
const check=require('node:child_process').spawnSync(exe,['--fixture-check'],{encoding:'utf8',windowsHide:true,timeout:5000})
assert.equal(check.stdout.trim(),'fixture-only')
process.env.PODFLOW_WEB_HOST=exe
const web=require('../tools/web-draw.cjs')
const {supervised}=require('../tools/queue.cjs')
async function task(name,n,autoDownload=true){
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'PODFLOW-step-'))
  const files=['base.png','motif.png'].map(v=>path.join(cwd,v)),events=[]
  const out=path.join(cwd,'web-result.bin')
  try{
    for(const file of files)fs.writeFileSync(file,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB','base64'))
    const response=await supervised(web,{input:'PODFLOW · 测试\n\n第 '+n+' / 2 张\nQA_TWO_INPUTS '+name,variant:n+'/2',files,cwd,
      autoDownload,onEvent:e=>events.push(e),stopped:()=>false,timeout:65000})
    assert.match(response.thread,/^web-/)
    assert.equal(events.filter(e=>e.started).length,1)
    assert.equal(events.some(e=>e.waiting),!autoDownload)
    web.verify(out,files)
    return fs.readFileSync(out)
  }finally{
    for(const f of [...files,out])if(fs.existsSync(f))fs.unlinkSync(f)
    if(!fs.readdirSync(cwd).length)fs.rmdirSync(cwd)
  }
}
async function checkPages(){
  const media=fs.readFileSync(path.join(__dirname,'../chrome/transfer.js'),'utf8').replaceAll('https://chatgpt.com','https://podflow-check.invalid')
  const page=fs.readFileSync(path.join(__dirname,'../desktop/gpt-page.js'),'utf8')
  fs.appendFileSync(path.join(base,'web-fixture.html'),'<script>'+media+'\n'+page+'</script>')
  assert.equal(await web.preflight(),true)
  const [a,b]=await Promise.all([task('QA_MANUAL',1,false),task('QA_AUTO',2)])
  assert.notDeepEqual(a,b)
  assert.deepEqual(await task('QA_VIEWER',2),b)
  console.log('Verified generated image preview, Chrome local blob transfer, draft protection and viewer download match direct file bytes')
  console.log('Verified parallel pages, two attachments, single submit, manual and automatic downloads, isolated results')
  await Promise.all([
    assert.rejects(task('QA_DOUBLE',1),/不唯一/),
    assert.rejects(task('QA_SWITCH',1),/不唯一/),
    assert.rejects(task('QA_INVALID',1),/下载失败/),
    assert.rejects(task('QA_LIMIT',1),/限额/)
  ])
  console.log('Verified next wave, duplicate/invalid/limited pages stopped')
}
checkPages().catch(e=>{console.error(e);process.exitCode=1})
