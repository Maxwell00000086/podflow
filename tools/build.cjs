// Package a completely offline file. Only --private includes the owner's local reference images.
const fs = require('node:fs')
const path = require('node:path')
const notes = require('./notes.cjs')
process.chdir(path.join(__dirname, '..'))
function jpegSize(b) {
  if (b.readUInt16BE(0) !== 0xffd8) throw Error('Expected a JPEG original')
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 255) throw Error('Invalid JPEG segment')
    const m = b[i+1]
    if ([192,193,194].includes(m)) return [b.readUInt16BE(i+7),b.readUInt16BE(i+5)]
    const n = b.readUInt16BE(i+2)
    if (n < 2 || m === 218) break
    i += 2 + n
  }
  throw Error('Unable to read JPEG size')
}
const personal = process.argv.includes('--private')
const refs = personal ? notes.map(([name,kind,keep,remove,tint,hint,rects],i)=>{
  const file=String(i+1).padStart(2,'0')+'.jpg'
  const data=fs.readFileSync('.local/originals/'+file)
  const [w,h]=jpegSize(data)
  return {id:'MX-0'+file.slice(0,2),name,kind,keep,remove,tint,hint,rects,mode:'保留原色',
    original:{name:file,w,h,data:'data:image/jpeg;base64,'+data.toString('base64')}, blanks:[]}
}) : []
const read=p=>fs.readFileSync(p,'utf8')
const src=read('index.html').replace('<link rel="stylesheet" href="src/studio.css">',()=>'<style>'+read('src/studio.css')+'</style>')
  .replace('id="seed">[]',()=> 'id="seed">'+JSON.stringify(refs).replaceAll('<','\\u003c'))
  .replace(/<script src="(src\/[\w.]+)"><\/script>/g,(_,file)=>'<script>'+read(file).replaceAll('</script','<\\/script')+'</script>')
if (src.includes('src="src/')||src.includes('href="src/')||personal&&!src.includes('data:image/jpeg;base64,')) throw Error('Check assets')
const dest=personal?'maxwell.html':'dist/maxwell.html'
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync(dest,src)
console.log(dest,refs.length,'references · author maxwell')
