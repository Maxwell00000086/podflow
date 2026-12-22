/* PODFLOW · Maxwell · MIT · local ZIP/STORE writer. No file ever leaves the browser. */
(function(root){
'use strict'
const encoder=new TextEncoder()
const crcTable=Array.from({length:256},(_,i)=>{
  for(let k=0;k<8;k++)i=i&1?0xedb88320^(i>>>1):i>>>1
  return i>>>0
})
function zip(entries){
  if(entries.length>=65535)throw Error('文件过多，请分批导出')
  const paths=new Set(),body=[],dir=[]
  let size=0,dsize=0
  const time=new Date()
  const date=((time.getFullYear()-1980)<<9)|((time.getMonth()+1)<<5)|time.getDate()
  const clock=(time.getHours()<<11)|(time.getMinutes()<<5)|(time.getSeconds()>>1)
  for(const [path,input] of entries){
    if(paths.has(path)||path.includes('..')||/[:\\]/.test(path)||path.startsWith('/'))throw Error('文件名冲突或不合法')
    paths.add(path)
    const name=encoder.encode(path),data=typeof input==='string'?encoder.encode(input):input
    if(name.length>65535||size+data.length>0x7fffffff)throw Error('单包过大，请分批导出')
    let crc=0xffffffff
    for(const b of data)crc=(crc>>>8)^crcTable[(crc^b)&255]
    const h=new Uint8Array(30),v=new DataView(h.buffer)
    v.setUint32(0,0x04034b50,true)
    v.setUint16(4,20,true);v.setUint16(6,2048,true)
    v.setUint16(10,clock,true);v.setUint16(12,date,true)
    v.setUint32(14,~crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true)
    v.setUint16(26,name.length,true)
    const c=new Uint8Array(46),d=new DataView(c.buffer)
    d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);c.set(h.subarray(4),6);d.setUint32(42,size,true)
    body.push(h,name,data);dir.push(c,name)
    size+=h.length+name.length+data.length;dsize+=c.length+name.length
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer)
  v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true)
  v.setUint32(12,dsize,true);v.setUint32(16,size,true)
  return new Blob([...body,...dir,end],{type:'application/zip'})
}
if(typeof module!=='undefined')module.exports=zip
else root.makeZip=zip
})(globalThis)
