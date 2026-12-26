// PODFLOW · Maxwell · MIT · local visual triage. Never treat a matching aspect ratio as proof of structure.
'use strict'
const cp=require('node:child_process'),path=require('node:path'),fs=require('node:fs')
const {promisify}=require('node:util')
async function inspect(file,base,bin){
  if(!bin)throw Error('缺少本地图片检查环境。')
  const {stdout}=await promisify(cp.execFile)(bin.exe,['-NoProfile','-NonInteractive','-File',path.join(__dirname,'image-check.ps1'),
    '-Candidate',file,'-Base',base],{windowsHide:true,timeout:45000,maxBuffer:16384})
  const result=JSON.parse(stdout.replace(/^\uFEFF/,''))
  if(!result.reference&&base.endsWith('.webp'))result.reference=webpSize(fs.readFileSync(base))
  return result
}
function webpSize(bytes){
  const type=bytes.toString('ascii',12,16)
  if(type==='VP8X')return {w:bytes.readUIntLE(24,3)+1,h:bytes.readUIntLE(27,3)+1}
  if(type==='VP8L'){
    const v=bytes.readUInt32LE(21)
    return {w:(v&16383)+1,h:((v>>>14)&16383)+1}
  }
  if(type==='VP8 ')return {w:bytes.readUInt16LE(26)&16383,h:bytes.readUInt16LE(28)&16383}
  throw Error('无法识别 WebP 画幅。')
}
function sample(sketch){
  const b=Buffer.from(sketch||'','base64')
  if(b.length!==24*24*3)throw Error('图片采样不完整。')
  return b
}
// Compare colour as well as local change. Shared white backgrounds alone must not trigger a match.
function similar(a,b){
  let diff=0,changed=0
  for(let i=0;i<a.length;i+=3){
    const r=Math.abs(a[i]-b[i]),g=Math.abs(a[i+1]-b[i+1]),v=Math.abs(a[i+2]-b[i+2])
    diff+=r+g+v
    if(Math.max(r,g,v)>15)changed++
    if(diff>a.length*3||changed>10)return false
  }
  return true
}
function assess({image,reference},prior){
  const curr=sample(image.sketch),warnings=[]
  if(![image.w,image.h,reference.w,reference.h].every(n=>Number.isInteger(n)&&n>0))throw Error('无法核对底图画幅。')
  if(Math.abs((image.w*reference.h)/(image.h*reference.w)-1)>0.02)
    warnings.push('画幅与底图偏差超过 2%（'+reference.w+'×'+reference.h+' → '+image.w+'×'+image.h+'），请核对裁切与拉伸')
  if(reference.sketch&&similar(curr,sample(reference.sketch)))warnings.push('与底图过于接近，请核对图案是否生效')
  for(const [id,sketch] of prior){
    if(similar(curr,sample(sketch))){warnings.push('画面疑似与 '+id+' 重复，请核对图案和文字');break}
  }
  return warnings.join('。')
}
module.exports={inspect,assess,similar,webpSize}
