// PODFLOW · Maxwell · isolated WinForms verification only. No account or network calls.
'use strict'
const path=require('node:path'),fs=require('node:fs')
const sandbox=path.resolve(__dirname,'..')
if(path.basename(sandbox)!=='sandbox'||!/^desktop-check-[a-f0-9]{32}$/.test(path.basename(path.dirname(sandbox))))throw Error('Check workspace required')
const acceleration={model:'gpt-6.3-astra',speed:'fast'}
const codex={id:'codex',name:'Codex QA',ready:true,images:true}
const environment=()=>({agents:[codex,{id:'claude',name:'QA',ready:false,images:false}],acceleration})
let n=0
function execute({profile,kind,input,files,onEvent}){
  if(profile?.model!==acceleration.model||profile.speed!==acceleration.speed||kind!=='design'||files.length!==1||
    !input.includes('PODFLOW 制图任务')||!input.includes('同批设计不重复')||!input.includes('第 '+(++n)+' / 2 张'))throw Error('Incorrect speed request or prompt')
  const base=path.join(sandbox,'04_成图','PODFLOW-001','PODFLOW-001-B001.png')
  if(!fs.readFileSync(base).equals(fs.readFileSync(files[0])))throw Error('Wrong reference image')
  onEvent({started:true})
  return {thread:'replay',result:'Local fixture'}
}
function generatedFile(){
  return path.join(sandbox,'04_成图','PODFLOW-001','PODFLOW-001-D001-A00'+n+'.png')
}
module.exports={environment,fastest:()=>acceleration,execute,probeOne:()=>codex,generatedFile,find:name=>name==='pwsh'?{exe:'pwsh.exe'}:null}
