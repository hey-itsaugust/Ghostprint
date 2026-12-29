const $=id=>document.getElementById(id), msg=s=>$('notice').textContent=s
let items=[],current,busy=false,downloadURL
const element=(tag,parent,text='',cls='')=>{
 const n=document.createElement(tag);n.textContent=text;n.className=cls;parent.append(n);return n
}
const photo=t=>['jpeg','png','webp','heic'].includes(t)
const size=b=>b.size<10000?(b.size/1000).toFixed(1)+' KB':(b.size/1e6).toFixed(2)+' MB'
const info=x=>x.type.toUpperCase()+' · '+x.detail+' · '+size(x.f)
const risk=x=>x.error?'Scan failed':x.partial?'Incomplete scan':Object.keys(x.tags).some(k=>/gps|location|author|artist|creator|owner|serial|embedded|comment|script|modifiedby/i.test(k))?'High exposure':Object.keys(x.tags).length?'Review fields':'No recognized fields'
function lock(v){
 busy=v;document.body.classList.toggle('busy',v)
 document.querySelectorAll('#work button,#options input,#options select,#sample,#choose,#pickAgain,[data-demo]').forEach(b=>b.disabled=v)
}
function invalidate(){
 if(downloadURL)URL.revokeObjectURL(downloadURL)
 downloadURL=null
 $('downloadPanel').hidden=true;$('clean').hidden=false
 items.forEach(x=>{delete x.after;delete x.failed;delete x.filename})
 msg('')
}
async function bitmap(blob,type){
 if(type==='heic')return (await import('./heic.js')).heicTo({blob,type:'bitmap'})
 return createImageBitmap(blob)
}
async function inspect(f,type){
 if(type==='pdf')return inspectPDF(f)
 if(type==='docx')return word(new Uint8Array(await f.arrayBuffer()))
 let im=await bitmap(f,type),preview,detail=im.width+' × '+im.height+' px'
 try{
 let c=document.createElement('canvas'),s=Math.min(1,360/Math.max(im.width,im.height))
 c.width=Math.max(1,im.width*s);c.height=Math.max(1,im.height*s)
 c.getContext('2d').drawImage(im,0,0,c.width,c.height);preview=c.toDataURL()
 }finally{im.close()}
 let tags={},partial=false
 try{tags=await photoTags(f)}catch{partial=true}
 if(type==='heic'&&!Object.keys(tags).length)partial=true
 if(type==='jpeg')Object.assign(tags,jpeg(new Uint8Array(await f.arrayBuffer())))
 return {tags,detail,preview,partial}
}
async function add(files){
 if(busy||!files.length)return
 if(files.length+items.length>50)return msg('Choose up to 50 files in total.')
 if([...files,...items.map(x=>x.f)].reduce((n,f)=>n+f.size,0)>500e6)return msg('This batch exceeds 500 MB. Split it into smaller groups.')
 invalidate();lock(true)
 try{
 for(let f of files){
 msg('Scanning '+(items.length+1)+' · '+f.name)
 let x={f,masks:[],tags:{}}
 try{
 if(f.size>50e6)throw Error('File exceeds 50 MB.')
 let sig=String.fromCharCode(...new Uint8Array(await f.slice(0,32).arrayBuffer()))
 x.type=sig.startsWith('%PDF-')?'pdf':sig.startsWith('ÿØÿ')?'jpeg':sig.startsWith('\x89PNG')?'png':sig.slice(8,12)==='WEBP'?'webp':sig.startsWith('PK')?'docx':/ftyp(heic|heix|mif1|hevc|msf1)/.test(sig)?'heic':''
 if(!x.type)throw Error('Unsupported file format.')
 Object.assign(x,await inspect(f,x.type))
 }catch(e){x.error=e.message||'Unable to read file.'}
 items.push(x)
 }
 current=items[0];msg('')
 }finally{lock(false);draw()}
}
function options(){
 const deep=$('mode').value==='deep',custom=$('mode').value!=='quick'
 return Object.fromEntries(['files','comments','scripts','flat','camera','date'].map(k=>[k,$(k).checked&&(['camera','date'].includes(k)?custom:deep)]))
}
function rows(x){
 let a=x.tags,b=x.after?.tags||Object.create(null)
 return [...new Set([...Object.keys(a),...Object.keys(b)])].map(k=>[k,a[k]??'—',!x.after?'—':!Object.hasOwn(b,k)?'Removed':!Object.hasOwn(a,k)?'Added':String(a[k])===String(b[k])?'Retained':'Changed',b[k]])
}
function limit(x){
 return (x.partial?'Some source fields could not be read. ':'')+({
 pdf:'Unverified · page content, hidden text, embedded image tags, custom data and scripts. Inspect the result.',
 docx:'Only standard property files are cleaned. Revisions, comments, media, thumbnails, custom XML and embedded content may remain.',
 jpeg:'Unverified · visible content, color profiles and unknown fields. Orientation can remain.',
 heic:'Primary image only. Exports PNG. Other images, depth and HDR may be lost. HEIC tags may be incomplete.',
 png:'Exports a single-frame PNG. Check visible details and colors.',
 webp:'Exports a single-frame PNG. Check visible details and colors.'
 })[x.type]
}
function draw(){
 if($('home').hidden!==!!items.length)window.scrollTo(0,0)
 $('home').hidden=!!items.length;$('work').hidden=!items.length
 if(!items.length){$('mode').value='quick';for(const box of document.querySelectorAll('#options input'))box.checked=box.defaultChecked;$('detail').replaceChildren();$('list').replaceChildren();$('report').replaceChildren();$('download').removeAttribute('href');return}
 let x=current,o=options(),valid=items.filter(t=>!t.error)
 $('queue').hidden=items.length<2
 $('count').textContent=items.length+' file'+(items.length===1?'':'s')
 $('list').replaceChildren()
 items.forEach(t=>{
 let b=element('button',$('list'),t.f.name,x===t?'selected':'')
 element('small',b,t.failed?'Export failed':t.after?(Object.keys(t.after.tags).length?'Fields remain · ':'Rechecked · ')+t.filename:risk(t))
 b.onclick=()=>{current=t;draw()}
 })
 $('jpegOptions').hidden=!valid.some(t=>t.type==='jpeg')
 $('pdfOptions').hidden=!valid.some(t=>t.type==='pdf')
 $('custom').hidden=$('mode').value==='quick';$('deep').hidden=$('mode').value!=='deep'
 $('clean').textContent='Clean '+valid.length+' file'+(valid.length===1?'':'s')
 $('clean').disabled=!valid.length
 $('caution').textContent=[valid.some(t=>t.tags['Signature or signature field'])?'Signature detected. Editing can invalidate it.':'',items.length>valid.length?'Failed scans will be skipped.':'',valid.some(t=>t.masks.length)?'Redacted photos export as flattened PNGs without EXIF.':'',valid.some(t=>['webp','png','heic'].includes(t.type))?'HEIC, WebP and PNG export as single-frame PNGs.':''].filter(Boolean).join(' ')
 let d=$('detail'),r=$('report');d.replaceChildren();r.replaceChildren()
 let box=element('div',d,'','file')
 if(x.preview){
 const image=element('img',box)
 image.alt=x.after&&x.masks.length?'Redacted copy':'Original preview'
 image.src=x.after&&x.masks.length?x.after.preview:x.preview
 if(photo(x.type)&&x.type!=='heic'&&!(x.after&&x.masks.length)){
  const u=URL.createObjectURL(x.f)
  image.onload=image.onerror=()=>URL.revokeObjectURL(u)
  image.src=u
 }
 }else element('div',box,x.type?.toUpperCase()||'?', 'document')
 let meta=element('div',box)
 element('span',meta,'Original · '+risk(x),'version '+(x.error||x.partial||risk(x)==='High exposure'?'warn':''))
 element('h3',meta,x.f.name)
 if(!x.error)element('small',meta,info(x))
 if(photo(x.type)&&!x.error)element('button',meta,x.masks.length?'Edit masks ('+x.masks.length+')':'Redact photo').onclick=edit
 element('button',meta,'Remove file').onclick=()=>{invalidate();items=items.filter(t=>t!==x);current=items[0];draw()}
 if(x.error)return element('p',d,x.error,'warning')
 if(x.failed)element('p',d,x.failed,'warning')
 if(x.after){
 element('h3',d,'Rechecked · '+x.filename,'ok')
 
 }
 element('h3',r,x.after?'Before and after':'Metadata')
 let data=rows(x)
 if(data.length){
 let table=element('table',r),h=element('tr',table)
 for(let col of (x.after?['Field','Before','After']:['Field','Value']))element('th',h,col)
 for(let [key,val,status,value] of data){
 let tr=element('tr',table)
 element('td',tr,key);element('td',tr,String(val).slice(0,800))
 if(!x.after)continue
 let td=element('td',tr,status,status==='Removed'?'ok':'')
 if(value!=null)element('small',td,String(value).slice(0,800))
 }
 }else element('p',r,'No supported fields detected.')
 element('p',r,limit(x))
}
async function pixels(x){
 const im=await bitmap(x.f,x.type)
 try{
 if(im.width*im.height>64e6)throw Error('Image too large for pixel editing.')
 let c=document.createElement('canvas');c.width=im.width;c.height=im.height
 let g=c.getContext('2d');g.drawImage(im,0,0)
 for(let [a,b,w,h] of x.masks)g.fillRect(a,b,w,h)
 let out=await new Promise(resolve=>c.toBlob(resolve,'image/png'))
 if(!out)throw Error('PNG encoding failed.')
 return out
 }finally{im.close()}
}
async function cleanOne(x,o){
 let b=x.type==='pdf'?await inspectPDF(x.f,o):x.type==='docx'?word(new Uint8Array(await x.f.arrayBuffer()),o):x.type==='jpeg'&&!x.masks.length?jpeg(new Uint8Array(await x.f.arrayBuffer()),o):await pixels(x)
 let type=b.type==='image/png'?'png':x.type
 let after=await inspect(b,type)
 if(after.partial||x.pages&&x.pages!==after.pages)throw Error('Could not verify output. Copy withheld.')
 if(Object.keys(after.tags).some(k=>/^(GPS|Author$|Creator$|Producer$|Metadata streams|Private application data|core\.xml|custom\.xml|app\.xml)/i.test(k))||
 o.files&&after.tags['Embedded files']||o.comments&&after.tags['Comments / markup']||o.scripts&&after.tags.Scripts)throw Error('Selected metadata remains. Copy withheld.')
 if(type==='jpeg'&&x.detail!==after.detail)throw Error('JPEG dimensions changed. Copy withheld.')
 x.after=after
 x.filename='clean-'+String(items.indexOf(x)+1).padStart(2,'0')+'.'+(type==='jpeg'?'jpg':type)
 return b
}
$('clean').onclick=async()=>{
 let o=options(),warn=[]
 if(items.some(x=>x.type==='pdf'||x.type==='docx'))warn.push('Modifying documents can invalidate digital signatures, even if undetected.')
 if(!$('pdfOptions').hidden&&$('mode').value==='deep')warn.push(o.flat?'All PDFs will become image-only. Links, forms, selectable text, layers, accessibility and attachments will be lost. Visible annotations can become permanent.':'Selected PDF content will be permanently removed from the copies. Form behavior and annotations may change.')
 if(warn.length&&!confirm(warn.join('\n')+'\nContinue?'))return
 invalidate();lock(true)
 try{
 let outputs=[],total=0
 for(let x of items){
 if(x.error)continue
 msg('Cleaning and checking '+(items.indexOf(x)+1)+' of '+items.length)
 try{
 let b=await cleanOne(x,o)
 if(total+b.size>600e6){delete x.after;throw Error('Batch output exceeds 600 MB. Split this batch.')}
 total+=b.size;outputs.push([x.filename,b])
 }catch(e){x.failed=e.message||'Export failed.'}
 }
 let n=outputs.length
 if(!n)return msg('No copies created. Check each file for details.')
 let [name,blob]=outputs[0]
 if(n>1){
 let map={}
 for(let [key,b] of outputs)map[key]=new Uint8Array(await b.arrayBuffer())
 blob=new Blob([fflate.zipSync(map,{level:0})],{type:'application/zip'});name='ghostprint.zip'
 }
 downloadURL=URL.createObjectURL(blob)
 let a=$('download');a.href=downloadURL;a.download=name;a.textContent=n>1?'Download ZIP ('+n+')':'Download copy'
 $('clean').hidden=true;$('downloadPanel').hidden=false
 window.dissolve?.()
 msg(n===items.length?'':n+' of '+items.length+' files exported. Review skipped files.')
 }catch(e){msg('Packaging failed. Try a smaller batch.')}
 finally{lock(false);draw()}
}
$('save').onclick=()=>{
 const data=items.map((x,i)=>({file:i+1,output:x.filename||null,verified:!!x.after,limitations:x.error?'Unreadable':limit(x),fields:rows(x).map(([key,,status])=>({field:/^(core|custom|app)\.xml/.test(key)?'Document property':key,status}))}))
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='privacy-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('options').onchange=()=>{invalidate();draw()}
$('back').onclick=()=>{invalidate();items=[];current=null;draw()}
$('drop').onclick=$('add').onclick=()=>{if(!busy)$('input').click()}
$('input').onchange=e=>{add([...e.target.files]);e.target.value=''}
window.ondragover=e=>{e.preventDefault();$('drop').classList.add('active')}
window.ondragleave=()=>$('drop').classList.remove('active')
window.ondrop=e=>{e.preventDefault();window.ondragleave();if(!$('editor').open)add([...e.dataTransfer.files])}
$('sample').onclick=async e=>{e.stopPropagation();try{await add([new File([await (await fetch('sample.jpg')).blob()],'Paris Walk.jpg',{type:'image/jpeg'})])}catch{msg('Sample unavailable.')}}
function setTheme(light){
 document.documentElement.classList.toggle('light',light)
 $('theme').setAttribute('aria-label',light?'Switch to dark mode':'Switch to light mode')
}
try{setTheme(localStorage.getItem('appearance')==='light')}catch{}
$('theme').onclick=()=>{
 const light=!document.documentElement.classList.contains('light')
 setTheme(light)
 try{localStorage.setItem('appearance',light?'light':'dark')}catch{}
}
$('help').onclick=()=>$('info').showModal()
document.querySelector('.close').onclick=()=>$('info').close()
async function edit(){
 lock(true)
 try{
 let x=current,im=await bitmap(x.f,x.type),c=$('canvas'),g=c.getContext('2d'),m=x.masks.slice(),start
 if(im.width*im.height>64e6){im.close();throw Error('Image too large for redaction.')}
 c.width=im.width;c.height=im.height
 function paint(rect){
 g.clearRect(0,0,c.width,c.height);g.drawImage(im,0,0)
 for(let a of m)g.fillRect(...a)
 if(rect)g.fillRect(...rect)
 }
 function point(e){let r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]}
 function rectangle(e){
 let [a,b]=start,[x,y]=point(e),l=Math.floor(Math.min(a,x)),t=Math.floor(Math.min(b,y))
 return [l,t,Math.ceil(Math.max(a,x))-l,Math.ceil(Math.max(b,y))-t]
 }
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);start=point(e)}
 c.onpointermove=e=>{if(start)paint(rectangle(e))}
 c.onpointerup=e=>{if(start){m.push(rectangle(e));start=null;paint()}}
 c.onpointercancel=()=>{start=null;paint()}
 $('undo').onclick=()=>{m.pop();paint()}
 $('cancel').onclick=()=>$('editor').close()
 $('apply').onclick=()=>{x.masks=m;invalidate();$('editor').close();draw()}
 $('editor').onclose=()=>{im.close();c.width=0}
 paint();$('editor').showModal()
 }catch(e){msg(e.message)}finally{lock(false);draw()}
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
