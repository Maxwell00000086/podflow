// PODFLOW · Maxwell · MIT · read-only Shopify Files lookup. No file upload or product mutation.
'use strict'
const version='2026-10'
const query='query PODFLOWFiles($q:String!, $after:String){files(first:100,after:$after,query:$q){nodes{... on MediaImage{fileStatus image{url}}}pageInfo{hasNextPage endCursor}}}'
async function lookup(req,env=process.env,send=fetch){
  const shop=String(env.PODFLOW_SHOPIFY_STORE||env.MAXWELL_SHOPIFY_STORE||'').trim().toLowerCase()
  const token=env.PODFLOW_SHOPIFY_READ_TOKEN||env.MAXWELL_SHOPIFY_READ_TOKEN
  if(!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop)||!token)throw Error('请配置店铺和只读访问令牌，或直接粘贴已上传文件的链接。')
  if(!Array.isArray(req.names)||!req.names.length||req.names.length>500||req.names.some(x=>!/^(?:MX|PODFLOW)-\d+-D\d+-A\d+\.(webp|png)$/.test(x)))throw Error('每次请选择 1 至 500 张工作台导出的图片。')
  const urls=new Set()
  for(let i=0;i<req.names.length;i+=20){
    let after=null
    const q=req.names.slice(i,i+20).map(n=>'filename:"'+n+'"').join(' OR ')
    for(let page=0;page<5;page++){
      const res=await send('https://'+shop+'/admin/api/'+version+'/graphql.json',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
        headers:{'Content-Type':'application/json','X-Shopify-Access-Token':token},
        body:JSON.stringify({query,variables:{q,after}})})
      if(!res.ok)throw Error('Shopify 返回 HTTP '+res.status+'。请核对访问权限或稍后重试。')
      const result=await res.json(),files=result.data?.files
      if(result.errors?.length||!files?.nodes)throw Error('请检查 Shopify Files 读取权限和 API 版本。')
      for(const item of files.nodes)if(item?.fileStatus==='READY'&&item.image?.url)urls.add(item.image.url)
      if(!files.pageInfo.hasNextPage)break
      after=files.pageInfo.endCursor
      if(page===4||!after)throw Error('匹配结果过多，请拆小批次。')
    }
  }
  return {shop,urls:[...urls]}
}
async function request(req){
  const data={type:'shopfiles',token:req.token}
  try{return {...data,...await lookup(req)}}
  catch(e){return {...data,message:/^(Shopify|请|每次|匹配)/.test(e.message)?e.message:'连接 Shopify 失败，未变更图片地址。'}}
}
module.exports={request,lookup}
