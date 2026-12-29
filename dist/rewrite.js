async function processPDF(bytes,opts){
 const {PDFDocument,PDFName:N,PDFDict:D,PDFArray:A,PDFRef:R,PDFStream:S,PDFInvalidObject:I}=PDFLib
 const doc=await PDFDocument.load(bytes,{updateMetadata:false,throwOnInvalidObject:true})
 const ctx=doc.context,root=ctx.trailerInfo.Root,found={},seen=new Set(),refs=new Set()
 const name=k=>N.of(k),get=(d,k)=>d.lookup(name(k)),del=(d,k)=>d.delete(name(k))
 const comments=/^\/(Text|FreeText|Line|Square|Circle|Polygon|PolyLine|Highlight|Underline|Squiggly|StrikeOut|Stamp|Caret|Ink|Popup|Sound|Redact)$/
 const subtype=d=>d instanceof D?String(get(d,'Subtype')):''
 if(opts)ctx.trailerInfo={Root:root}
 const queue=[root]
 while(queue.length){
  let v=queue.pop()
  if(v instanceof R){refs.add(v);v=ctx.lookup(v)}
  if(!v||seen.has(v))continue
  seen.add(v)
  if(v instanceof I)throw Error('Unsupported PDF object.')
  if(v instanceof S)v=v.dict
  if(v instanceof A){
   for(let i=v.size()-1;i>=0;i--){
    let item=v.lookup(i),t=subtype(item)
    if((opts?.comments&&comments.test(t))||(opts?.files&&(t==='/FileAttachment'||item instanceof D&&item.has(name('EF')))))v.remove(i)
    else queue.push(v.get(i))
   }
  }
  if(!(v instanceof D))continue
  let has=k=>v.has(name(k)),t=subtype(v)
  if(has('ByteRange')||String(get(v,'FT'))==='/Sig'||has('Perms'))found['Signature or signature field']='Detected'
  if(has('OCProperties')||has('OCGs'))found['Optional layers']='Present'
  if(has('Metadata'))found['Metadata streams']='Present'
  if(has('PieceInfo'))found['Private application data']='Present'
  if(has('EmbeddedFiles')||has('EF')||has('AF')||t==='/FileAttachment')found['Embedded files']='Present'
  if(comments.test(t))found['Comments / markup']='Present'
  if(has('JS')||has('JavaScript'))found['Scripts']='Present'
  if(opts){
   for(let k of ['Metadata','PieceInfo','LastModified'])del(v,k)
   if(opts.files)for(let k of ['EmbeddedFiles','AF','EF','RF'])del(v,k)
   if(opts.scripts){
    for(let k of ['JavaScript','JS','AA'])del(v,k)
    if(String(get(v,'S'))==='/JavaScript')del(v,'S')
   }
   if(opts.comments){del(v,'Popup');del(v,'IRT')}
  }
  for(let [,value] of v.entries())queue.push(value)
 }
 if(!opts)return found
 for(let [ref] of ctx.enumerateIndirectObjects())if(!refs.has(ref))ctx.delete(ref)
 const data=await doc.save({useObjectStreams:false,updateFieldAppearances:false,addDefaultPage:false})
 return new Blob([data],{type:'application/pdf'})
}
