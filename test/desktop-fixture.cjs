// PODFLOW · Maxwell · MIT · replay existing private fixtures only inside a throwaway native-check workspace.
// This adapter never invokes a remote service or creates an image.
'use strict'
const {executeJob}=require('../tools/runner.cjs')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(process.argv[2]||'.')
if(path.basename(root)!=='sandbox'||!/^desktop-check-[a-f0-9]{32}$/.test(path.basename(path.dirname(root))))throw Error('Check workspace required')
const base=path.join(root,'04_成图','MX-009')
const getFile=name=>path.join(base,'MX-009-'+name+'.png')
const id='qa-return'
const folder=path.join(root,'.podflow','jobs')
const index=path.join(root,'.podflow','flows','main','MX-009')
fs.mkdirSync(index,{recursive:true})
fs.writeFileSync(path.join(index,id+'.job'),'')
const job={id,space:'main',context:'MX-009',schema:1,title:'QA local replay',status:'queued',total:1,done:0,images:[],history:[],brief:'Fixture replay only'}
fs.writeFileSync(path.join(folder,id+'.json'),JSON.stringify(job),{flag:'wx'})
const input='data:image/png;base64,'+fs.readFileSync(getFile('B002')).toString('base64')
executeJob(root,{id,op:'execute',stage:'design',provider:'codex',source:'MX-009-B002',input},{
 probeOne:()=>({name:'Replay',ready:true,images:true}),
 execute:async({onEvent})=>{onEvent({started:true});return {thread:'replay',result:'QA response'}},
 generatedFile:()=>getFile('D001-A001')
}).then(j=>{if(j.status!=='done')throw Error(j.note);console.log('Verified local fixture replay')})
