// PODFLOW · Maxwell · MIT · private loopback test, no browser profile, model or WAN.
'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm')
const crypto=require('node:crypto'),net=require('node:net')
const connector=require('../tools/chrome.cjs')
const panel=fs.readFileSync(path.join(__dirname,'..','chrome','panel.js'),'utf8')
const temp=t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'podflow-connector-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  return dir
}
async function fixture(t){
  const server=net.createServer()
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  const port=server.address().port
  await new Promise(r=>server.close(r))
  const key=crypto.randomBytes(32).toString('hex')
  const link=connector.create(key,port)
  t.after(()=>link.stop())
  const url='http://127.0.0.1:'+port+'/podflow'
  const asks=[]
  const request=async(_,opts)=>{
    assert.equal(_, 'http://127.0.0.1:'+connector.port+'/podflow')
    assert.equal(opts.credentials,'omit')
    const input={...opts,headers:{...opts.headers,origin:'chrome-extension://'+'b'.repeat(32)}}
    asks.push(input)
    return fetch(url,input)
  }
  const client=vm.runInNewContext(panel.slice(0,panel.indexOf('function card()'))+'\n;send',{
    TextEncoder,AbortSignal,crypto:crypto.webcrypto,PODFLOW_PAIR:key,fetch:request,document:{querySelector:()=>({})}
  })
  return {link,url,client,asks}
}
test('Chrome 连接器首次准备只写本机目录，再次准备保留配对',t=>{
  const dir=temp(t),prev=process.env.LOCALAPPDATA
  process.env.LOCALAPPDATA=dir
  t.after(()=>{if(prev===undefined)delete process.env.LOCALAPPDATA;else process.env.LOCALAPPDATA=prev})
  const folder=connector.prepare(),key=connector.secret()
  assert.equal(connector.prepare(),folder)
  assert.equal(connector.secret(),key)
  assert.ok(folder.startsWith(dir+path.sep))
  for(const name of ['panel.js','transfer.js','gpt-page.js','open.js','manifest.json','panel.html'])assert.ok(fs.existsSync(path.join(folder,name)))
  const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json')))
  assert.deepEqual(manifest.permissions,['scripting'])
  assert.deepEqual(manifest.host_permissions,['https://chatgpt.com/*','http://127.0.0.1/*'])
})
test('Chrome 登录检测与两张自动下载，反序回传、保留草稿，拒收附件和重复交接',async t=>{
  const {link,url,client,asks}=await fixture(t)
  t.mock.method(require('../tools/providers.cjs'),'find',()=>({exe:'fixture'}))
  // Real image decoding runs separately in the compiled offline browser test.
  t.mock.method(require('../tools/quality.cjs'),'inspect',async()=>({image:{w:640,h:800}}))
  const probe=link.preflight()
  const first=await client('poll')
  const probeId=first.list[0].id
  assert.ok((await client('job',probeId)).probe)
  assert.ok((await client('ready',probeId)).end)
  assert.equal(await probe,true)
  assert.equal((await fetch(url,asks[0])).status,403)
  const idle=client('poll')
  const dirs=[temp(t),temp(t)],events=[[],[]]
  const input=Buffer.from('89504e470d0a1a0a'+'bb'.repeat(51),'hex')
  const images=[1,2].map(n=>Buffer.concat([input,Buffer.from([n])]))
  const pending=dirs.map((cwd,i)=>{
    const base=path.join(cwd,'base.png')
    fs.writeFileSync(base,input)
    return link.execute({cwd,files:[base],variant:(i+1)+'/2',autoDownload:true,input:'PODFLOW '+i,onEvent:e=>events[i].push(e)})
  })
  const wave=await idle
  assert.equal(wave.list.length,2)
  for(const i of [1,0]){
    const id=wave.list[i].id
    const job=await client('job',id)
    assert.equal(job.autoDownload,true)
    assert.equal(job.prompt,'PODFLOW '+i)
    await assert.rejects(client('job',id),/closed/)
    await assert.rejects(client('image',id,{base64:images[i].toString('base64')}),/closed/)
    await client('opened',id)
    await client('sent',id)
    assert.ok((await client('image',id,{base64:input.toString('base64')})).invalid)
    assert.ok((await client('image',id,{base64:images[i].toString('base64')})).saved)
    assert.ok((await client('closed',id,{closed:i===1})).end)
    assert.match((await pending[i]).result,i===1?/已关闭/:/草稿/)
    assert.deepEqual(fs.readFileSync(path.join(dirs[i],'web-result.bin')),images[i])
    assert.equal(events[i].filter(e=>e.started).length,1)
    assert.ok(events[i].some(e=>e.receiving))
  }
})
test('连接器版本不兼容时给出刷新提示，不会交接制图数据',async t=>{
  const {link,client}=await fixture(t)
  const check=link.connected(1000)
  assert.equal((await client('poll',undefined,{protocol:0})).update,true)
  await assert.rejects(check,/刷新/)
})
test('原图确认后丢失关页回执，保留下载结果而且不再提交',async t=>{
  const {link,client}=await fixture(t)
  t.mock.method(require('../tools/providers.cjs'),'find',()=>({exe:'fixture'}))
  t.mock.method(require('../tools/quality.cjs'),'inspect',async()=>({image:{w:300,h:300}}))
  const probe=link.preflight()
  const id=(await client('poll')).list[0].id
  await client('job',id)
  await client('ready',id)
  await probe
  const cwd=temp(t)
  const pending=link.execute({cwd,files:[],variant:'1/1',input:'PODFLOW',autoDownload:true,onEvent:()=>{}})
  const child=(await client('poll')).list[0].id
  await client('job',child)
  await client('opened',child)
  await client('sent',child)
  const bytes=Buffer.from('ffd8ff'+'ee'.repeat(64),'hex')
  assert.equal((await client('image',child,{base64:bytes.toString('base64')})).saved,true)
  await client('fail',child,{reason:'closed'})
  assert.match((await pending).result,/未确认关页/)
  assert.deepEqual(fs.readFileSync(path.join(cwd,'web-result.bin')),bytes)
})
