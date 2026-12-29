import * as lib from './pdf.min.mjs'
lib.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs'
export async function openDoc(data){
 const job=lib.getDocument({data,isEvalSupported:false,useSystemFonts:true})
 try{return await job.promise}catch(e){await job.destroy();throw Error('Unable to open this PDF. Choose a valid, unlocked PDF.')}
}
export async function render(doc,index,max){
 const page=await doc.getPage(index), {width,height}=page.getViewport({scale:1})
 if(!(width>0&&height>0&&Math.max(width,height)<=14400))throw Error('Unsupported page size.')
 const viewport=page.getViewport({scale:Math.min(2,max/Math.max(width,height))})
 const canvas=document.createElement('canvas')
 canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
 await page.render({canvasContext:canvas.getContext('2d'),viewport,annotationMode:lib.AnnotationMode.ENABLE_STORAGE}).promise
 page.cleanup()
 return {canvas,width,height}
}
// Emit only page geometry, drawing commands and freshly encoded image streams.
export async function flatten(doc,progress){
 let parts=[],offsets=[0],pos=0
 function write(data){parts.push(data);pos+=typeof data==='string'?data.length:data.size}
 function obj(id,body){offsets[id]=pos;write(id+' 0 obj\n'+body+'\nendobj\n')}
 write('%PDF-1.4\n')
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>')
 obj(2,'<< /Type /Pages /Count '+doc.numPages+' /Kids ['+Array.from({length:doc.numPages},(_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>')
 for(let i=0;i<doc.numPages;i++){
  progress(i+1)
  const {canvas,width,height}=await render(doc,i+1,3000)
  const jpg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.93))
  const id=3+i*3, wh=width.toFixed(3)+' '+height.toFixed(3)
  obj(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+wh+'] /Resources << /XObject << /Im '+(id+2)+' 0 R >> >> /Contents '+(id+1)+' 0 R >>')
  const cmd='q '+width.toFixed(3)+' 0 0 '+height.toFixed(3)+' 0 0 cm /Im Do Q'
  obj(id+1,'<< /Length '+cmd.length+' >>\nstream\n'+cmd+'\nendstream')
  offsets[id+2]=pos
  write((id+2)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.size+' >>\nstream\n')
  write(jpg);write('\nendstream\nendobj\n');canvas.width=0
  if(pos>250e6)throw Error('The clean PDF exceeds 250 MB. Try a shorter document.')
 }
 let start=pos
 write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
 for(const o of offsets.slice(1))write(String(o).padStart(10,'0')+' 00000 n \n')
 write('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n')
 return new Blob(parts,{type:'application/pdf'})
}
