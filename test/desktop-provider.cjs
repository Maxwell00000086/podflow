// PODFLOW · Maxwell · isolated WinForms verification only. No account or network calls.
'use strict'
const path=require('node:path'),fs=require('node:fs')
const sandbox=path.resolve(__dirname,'..')
if(path.basename(sandbox)!=='sandbox'||!/^desktop-check-[a-f0-9]{32}$/.test(path.basename(path.dirname(sandbox))))throw Error('Check workspace required')
const acceleration={model:'gpt-6.3-astra',speed:'fast'}
const codex={id:'codex',name:'Codex QA',ready:true,images:true}
const environment=()=>({agents:[codex,{id:'claude',name:'QA',ready:false,images:false}],acceleration,capacity:8,sessions:true})
let n=0
async function execute({profile,kind,input,files,onEvent,cwd}){
  if(kind==='vision'){
    const keys=JSON.parse(fs.readFileSync(path.join(cwd,'review.schema.json'),'utf8')).required
    if(files.length!==keys.length+1||!input.includes('独立服装商品图视觉质检员'))throw Error('Invalid review')
    const fields=Object.fromEntries(Object.keys(require('./vision.cjs').criteria).map(k=>[k,{grade:'ok',evidence:'审核界面测试'}]))
    return {thread:'review-fixture',result:JSON.stringify(Object.fromEntries(keys.map(k=>[k,{...fields,visible:'样片 '+k,fix:'无需修改'}])))}
  }
  if(input.includes('本张样品方向')){
    if(!profile||profile.speed!==acceleration.speed||files.length!==2||!input.includes('第 1 / ')||
      fs.readFileSync(files[0]).equals(fs.readFileSync(files[1])))throw Error('Incorrect follow-up inputs')
    fs.writeFileSync(path.join(sandbox,'series-pilot.txt'),'Distinct sample and blank, fast mode',{flag:'wx'})
    throw Error('Stop after checking the first follow-up request')
  }
  if(!profile){
    const slot=input.match(/第 ([12]) \/ 2 张/)?.[1]
    if(!slot)throw Error('Incorrect sample prompt')
    return {thread:slot,result:'Local pilot fixture'}
  }
  if(profile?.model!==acceleration.model||profile.speed!==acceleration.speed||kind!=='design'||files.length!==1||
    !input.includes('PODFLOW 制图任务')||!input.includes('同批设计不重复')||!input.includes('第 '+(++n)+' / 2 张'))throw Error('Incorrect speed request or prompt')
  const base=path.join(sandbox,'04_成图','PODFLOW-001','PODFLOW-001-B001.png')
  if(!fs.readFileSync(base).equals(fs.readFileSync(files[0])))throw Error('Wrong reference image')
  onEvent({started:true})
  const slot=n
  await new Promise(resolve=>setTimeout(resolve,slot===1?140:20))
  if(n!==2)throw Error('Expected concurrent work')
  return {thread:String(slot),result:'Local fixture'}
}
function generatedFile(n){
  return path.join(sandbox,'04_成图','PODFLOW-001','PODFLOW-001-D001-A00'+n+'.png')
}
async function session({onThread,group,submit,stop}){
  if(group.join(',')!=='1,2')throw Error('Expected one group of two')
  const session='00000000-0000-4000-8000-000000000009'
  onThread(session)
  const flag=path.join(sandbox,'pause-once.txt')
  if(!fs.existsSync(flag)){
    fs.writeFileSync(flag,'pause before dispatch')
    for(let i=0;i<100&&!stop();i++)await new Promise(r=>setTimeout(r,120))
    if(!stop())throw Error('Pause action missing')
    return
  }
  const stats=await submit(session)
  if(stats.done!==2)throw Error('Unexpected group result')
}
module.exports={inspect:(f,b)=>require('./quality.cjs').inspect(f,b,{exe:'pwsh.exe'}),session,capacity:()=>8,environment,fastest:()=>acceleration,execute,probeOne:()=>codex,generatedFile,find:name=>name==='pwsh'?{exe:'pwsh.exe'}:null}
