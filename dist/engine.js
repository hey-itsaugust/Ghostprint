async function photoTags(blob){
 const view=new DataView(await blob.arrayBuffer())
 const four=i=>String.fromCharCode(...new Uint8Array(view.buffer,i,4))
 const extras=Object.create(null)
 if(four(0)==='RIFF'&&four(8)==='WEBP'){
  for(let i=12;i+8<=view.byteLength;){
   const id=four(i),n=view.getUint32(i+4,true),end=i+8+n
   if(end>view.byteLength)throw Error('Incomplete WebP data.')
   if(id==='EXIF'){
    const start=i+8+(n>=6&&four(i+8)==='Exif'?6:0)
    const fields=await exifr.parse(view.buffer.slice(start,end),{reviveValues:false}).catch(()=>null)
    if(fields&&Object.keys(fields).length)Object.assign(extras,fields)
    else extras.EXIF='Embedded metadata'
   }
   if(id==='XMP ')extras.XMP='Embedded metadata'
   i=end+n%2
  }
  return formatTags(extras)
 }
 if(four(1)==='PNG\r'){
  for(let i=8;i+12<=view.byteLength;){
   const id=four(i+4),n=view.getUint32(i)
   if(['tEXt','iTXt','zTXt'].includes(id)){
    const bytes=new Uint8Array(view.buffer,i+8,Math.min(n,4096)),cut=bytes.indexOf(0)
    if(cut>0)extras[new TextDecoder().decode(bytes.slice(0,cut))]=id==='tEXt'?new TextDecoder('latin1').decode(bytes.slice(cut+1)):'Embedded text'
   }
   i+=12+n
  }
 }
 if(four(4)==='ftyp'){
  const b=new Uint8Array(view.buffer)
  for(let i=0;i<b.length-12;i++){
   if(b[i]!==73&&b[i]!==77)continue
   if(four(i)!=='MM\0*'&&four(i)!=='II*\0')continue
   let data=await exifr.parse(view.buffer.slice(i,Math.min(i+4e6,b.length)),{reviveValues:false}).catch(()=>null)
   if(data&&!data.errors&&Object.keys(data).length)return formatTags(data)
  }
 }
 let tags=await exifr.parse(blob,{xmp:true,iptc:true,tiff:true,exif:true,gps:true,reviveValues:false,ihdr:false,translateValues:true})||{}
 if(tags.errors?.length)throw Error("Incomplete scan")
 return formatTags({...extras,...tags})
}
function formatTags(tags){
 let out=Object.create(null)
 if(Number.isFinite(tags.latitude)&&Number.isFinite(tags.longitude)){
 out['GPS location']=tags.latitude.toFixed(6)+', '+tags.longitude.toFixed(6)
 for(const k of ['latitude','longitude','GPSLatitude','GPSLongitude','GPSLatitudeRef','GPSLongitudeRef'])delete tags[k]
 }
 const labels={Make:'Device maker',Model:'Device model',DateTimeOriginal:'Captured on',ModifyDate:'Modified on',Artist:'Creator'}
 for(let [k,v] of Object.entries(tags)){
 if(v==null||v===''||/^(ImageWidth|ImageHeight|ColorType|BitDepth|Compression|Filter|Interlace|XResolution|YResolution|ResolutionUnit|ColorSpace|ExifImageWidth|ExifImageHeight)$/.test(k))continue
 out[labels[k]||k.replace(/([a-z])([A-Z])/g,'$1 $2')]=ArrayBuffer.isView(v)?'Embedded data':typeof v==='object'?JSON.stringify(v):v
 }
 return out
}
async function properties(d){
 const {info,metadata}=await d.getMetadata(),out=Object.create(null)
 for(let k of ['Author','Creator','Title','Subject','Keywords','Producer','CreationDate','ModDate','Custom']){
 if(info[k])out[k]=k==='Custom'?JSON.stringify(info[k]):String(info[k]).replace(/^D:(\d{4})(\d\d)(\d\d)(\d\d)(\d\d).*/, '$1-$2-$3 $4:$5')
 }
 if(metadata)for(let [k,v] of Object.entries(metadata.getAll()))if(v)out[k]=String(v)
 if(info.IsAcroFormPresent||info.IsXFAPresent)out['Form fields']='Present'
 const attachments=await d.getAttachments()
 if(attachments)out.Attachments=Object.keys(attachments).join(', ')
 return out
}
async function inspectPDF(blob,opts){
 let bytes=await blob.arrayBuffer(),lib=await import('./pdf.js')
 let doc=await lib.openDoc(bytes.slice(0))
 try{
 if(opts){let rewritten=await processPDF(bytes,opts);if(!opts.flat)return rewritten;let clean=await lib.openDoc(await rewritten.arrayBuffer());try{return await lib.flatten(clean,()=>{})}finally{await clean.destroy()}}
 let tags={...await properties(doc),...await processPDF(bytes)}
 if(/\/ByteRange\s*\[/.test(new TextDecoder('latin1').decode(bytes)))tags['Signature or signature field']='Detected'
 return {tags,pages:doc.numPages,detail:doc.numPages+(doc.numPages===1?' page':' pages'),preview:(await lib.render(doc,1,420)).canvas.toDataURL()}
 }finally{await doc.destroy()}
}
function word(bytes,opts){
 let total=0
 const files=fflate.unzipSync(bytes,{filter(f){total+=f.originalSize;if(total>120e6||!Number.isFinite(total))throw Error('Word package too large.');return true}})
 if(!files['word/document.xml'])throw Error('Expected a DOCX document.')
 let tags=Object.create(null)
 for(let [path,data] of Object.entries(files)){
 if(/_xmlsignatures/i.test(path))tags['Signature or signature field']='Detected'
 if(/^word\/(comments|embeddings)/i.test(path))tags['Comments or embedded files']='Present'
 if(!/^docProps\/(core|app|custom)\.xml$/i.test(path))continue
 let xml=new DOMParser().parseFromString(fflate.strFromU8(data),'application/xml')
 if(xml.querySelector('parsererror'))throw Error('Unreadable Word properties.')
 for(let el of [...xml.documentElement.children]){
 if(el.textContent.trim())tags[path.split('/')[1]+' · '+(el.getAttribute('name')||el.localName)]=el.textContent
 if(opts)el.remove()
 }
 if(opts)files[path]=fflate.strToU8(new XMLSerializer().serializeToString(xml))
 }
 return opts?new Blob([fflate.zipSync(files)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}):{tags,detail:'Word document'}
}
function jpeg(b,o){
 // Keep compressed scans byte-for-byte, including progressive scans and restart markers.
 let chunks=[b.subarray(0,2)],p=2,exif,extra={},end=false
 while(p<b.length){
 let start=p
 if(b[p++]!==255)throw Error('Invalid JPEG segment.')
 while(b[p]===255)p++
 let m=b[p++]
 if(m===217){chunks.push(b.subarray(start,p));end=true;break}
 let n=b[p]*256+b[p+1],next=p+n
 if(!(n>=2&&next<=b.length))throw Error('Incomplete JPEG.')
 let id=String.fromCharCode(...b.subarray(p+2,Math.min(next,p+16)))
 if(m===225&&id.startsWith('Exif\0\0'))exif=b.subarray(p+2,next)
 if(m===254)extra['JPEG comment']='Present'
 if(m===237)extra['Photoshop / IPTC block']='Present'
 if(m===225&&!id.startsWith('Exif'))extra['Additional metadata block']='Present'
 if(m===224&&id.startsWith('JFIF')&&n>=16){
 let h=b.slice(start,p+16);h[h.length-2]=h[h.length-1]=0;h[h.length-16]=0;h[h.length-15]=16;chunks.push(h)
 }else if(m===226&&id.startsWith('ICC_PROFILE\0')||m===238&&id.startsWith('Adobe')&&n===14||m<224||m>239&&m!==254)chunks.push(b.subarray(start,next))
 p=next
 if(m===218){
 let scan=p
 while(p<b.length){
 if(b[p]!==255){p++;continue}
 if(b[p+1]===0||b[p+1]>=208&&b[p+1]<=215){p+=2;continue}
 break
 }
 chunks.push(b.subarray(scan,p))
 }
 }
 if(!end)throw Error('Missing JPEG end marker.')
 if(!o)return extra
 if(exif){
 let src
 try{src=piexif.load(Array.from(exif,x=>String.fromCharCode(x)).join(''))}catch{throw Error('Unsupported EXIF. Cannot safely preserve orientation.')}
 let keep={'0th':{},Exif:{}}
 let orientation=src['0th'][274]
 if(orientation>=2&&orientation<=8)keep['0th'][274]=orientation
 for(let key of [...o.camera?[33434,33437,34855,37377,37378,37380,37383,37385,37386,41986,41987,41989]:[],...o.date?[36867,36868]:[]]){
 let value=src.Exif[key]
 if(value!=null&&(key!==36867&&key!==36868||/^\d{4}:\d\d:\d\d \d\d:\d\d:\d\d$/.test(value)))keep.Exif[key]=value
 }
 if(orientation>1||Object.keys(keep.Exif).length){
 let data=piexif.dump(keep),n=data.length+2
 chunks.splice(1,0,Uint8Array.of(255,225,n>>8,n&255),Uint8Array.from(data,x=>x.charCodeAt(0)))
 }
 }
 return new Blob(chunks,{type:'image/jpeg'})
}
