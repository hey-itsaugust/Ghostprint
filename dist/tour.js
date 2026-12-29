;(()=>{
 const motion=matchMedia('(prefers-reduced-motion: reduce)')
 const go=node=>node.scrollIntoView({behavior:motion.matches?'instant':'smooth'})
 $('explore').onclick=()=>go($('reveal'))
 $('toTop').onclick=()=>go(document.querySelector('header'))
 $('pickAgain').onclick=()=>$('choose').click()
 const photoFile=async()=>{
  const response=await fetch('sample.jpg')
  if(!response.ok)throw Error('Sample unavailable')
  return new File([await response.blob()],'Paris Walk.jpg',{type:'image/jpeg'})
 }
 const observer=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){
   const node=entry.target
   if(!motion.matches)node.animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'translateY(0)'}],{duration:520,easing:'ease-out'})
   observer.unobserve(node)
  }
 },{rootMargin:'60px'})
 document.querySelectorAll('.chapter').forEach(n=>observer.observe(n))
 async function pdfFile(){
  const doc=await PDFLib.PDFDocument.create()
  doc.setTitle('A walk through Paris')
  doc.setAuthor('Alex Morgan')
  doc.setSubject('Weekend itinerary')
  doc.setCreator('Ghostprint sample')
  const page=doc.addPage([480,590])
  const ink=PDFLib.rgb(.1,.1,.12)
  const title=await doc.embedFont(PDFLib.StandardFonts.TimesRomanItalic)
  const line=(text,y,size=14)=>page.drawText(text,{x:46,y,size,color:ink})
  line('PARIS   /   SATURDAY',530,11)
  page.drawText('A walk through Paris',{font:title,x:44,y:450,size:41,color:ink})
  page.drawLine({start:{x:46,y:416},end:{x:434,y:416},color:ink,thickness:1})
  line('09:00     Coffee on Rue des Martyrs',360)
  line('10:30     Walk up to Montmartre',308)
  line('12:00     Lunch near Place du Tertre',256)
  line('Ghostprint sample document',48,11)
  return new File([await doc.save()],'Paris itinerary.pdf',{type:'application/pdf'})
 }
 let loading=false
 for(const button of document.querySelectorAll('[data-demo]'))button.onclick=async()=>{
  if(busy||loading)return
  loading=true
  const mode=button.dataset.demo
  try{
   const files=await Promise.all(mode==='batch'?[photoFile(),pdfFile()]:[mode==='pdf'?pdfFile():photoFile()])
   if(busy||items.length)return
   $('mode').value=mode==='custom'?'custom':'quick'
   $('date').checked=mode==='custom';$('camera').checked=false
   await add(files)
   if(!current||current.error)return
   if(mode==='redact')await edit()
   if(mode==='report'){
    await $('clean').onclick()
    go($('report'))
   }
   if(mode==='custom')go($('options'))
  }catch{msg('Sample unavailable. Try choosing a file.')}
  finally{loading=false}
 }
})()
