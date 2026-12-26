// PODFLOW offline bundler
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
const desktop=process.argv.includes('--desktop')
if(personal&&fs.existsSync('.local/blank-records.json')){
  for(const rec of JSON.parse(read('.local/blank-records.json'))){
    const r=refs.find(r=>r.id===rec.商品型号)
    const png=fs.readFileSync(rec.图片路径)
    if(!r||rec.版本!=='B'+String(r.blanks.length+1).padStart(3,'0')||png.readUInt32BE(0)!==0x89504e47)
      throw Error('Check blank version '+rec.图片编号)
    const file={name:path.basename(rec.图片路径),w:png.readUInt32BE(16),h:png.readUInt32BE(20),data:'data:image/png;base64,'+png.toString('base64')}
    r.blanks.push({id:rec.版本,file,keep:r.keep,tint:r.tint,mode:rec.用途,ok:false,exact:true,tool:rec.生成工具,time:rec.生成时间,prompt:rec.提示词})
  }
}
if(personal&&fs.existsSync('03_出图任务')){
  const entries=fs.readdirSync('03_出图任务')
  for(const r of refs)r.reserved=entries.map(x=>x.replace(/\.csv$/i,'')).filter(x=>x.startsWith(r.id+'-D')&&/^(?:MX|PODFLOW)-\d+-D\d+$/.test(x))
}
const study=personal&&fs.existsSync('.local/collection07.json')?JSON.parse(read('.local/collection07.json')):null
const pacific=personal&&fs.existsSync('.local/collection08.json')?JSON.parse(read('.local/collection08.json')):null
const src=read('index.html')
  .replace('id="PODFLOW-pacific">null',()=> 'id="PODFLOW-pacific">'+JSON.stringify(pacific).replaceAll('<','\\u003c'))
  .replace('id="PODFLOW-studies">null',()=> 'id="PODFLOW-studies">'+JSON.stringify(study).replaceAll('<','\\u003c')).replace('<link rel="stylesheet" href="src/studio.css">',()=>'<style>'+read('src/studio.css')+'</style>')
  .replace('id="seed">[]',()=> 'id="seed">'+JSON.stringify(refs).replaceAll('<','\\u003c'))
  .replace(/<script src="(src\/[\w.]+)"><\/script>/g,(_,file)=>'<script>'+read(file).replaceAll('</script','<\\/script')+'</script>')
if (src.includes('src="src/')||src.includes('href="src/')||personal&&!src.includes('data:image/jpeg;base64,')) throw Error('Check assets')
const check=process.argv.indexOf('--check')
const base=check<0?'dist/PODFLOW-0.13.0':path.relative('.',process.argv[check+1]||'')
if(check>=0&&!/^[.]local[/\\]desktop-check-[a-f0-9]{32}$/.test(base))throw Error('Unexpected check directory')
const dest=desktop?path.join(base,'app','index.html'):personal?'podflow.html':'dist/podflow.html'
fs.mkdirSync(path.dirname(dest),{recursive:true})
fs.writeFileSync(dest,src)
console.log(dest,refs.length,'references · author Maxwell')
