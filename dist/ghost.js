// Project a draped point cloud. The edge of each fold collects more light.
(()=>{
 const canvas=document.getElementById('spirit'),g=canvas.getContext('2d'),N=1000
 canvas.width=canvas.height=N
 let seed=1383
 const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
 const {sin,cos,pow,sqrt,abs,max,min,PI}=Math
 g.fillStyle='#eeeff3'
 let cloud=[]
 for(let i=0;i<245000;i++){
  let a=random()*2*PI-PI,v=random(),t=max(0,(v-.39)/.61)
  let r=v<.39?sqrt(1-(1-v/.39)**2):1
  let phase=5*a+2.3*t+.35*sin(6*t),fold=sin(phase)+.38*cos(a*8-3*t)
  r*=1+t*t*.42+fold*t**1.6*.23
  let x=235*r*sin(a),z=235*r*cos(a),y=690*v-335
  y+=(70*sin(4*a+1.3)+28*cos(7*a-.6))*t**3
  x+=t*t*117-44+15*sin(7*t)
  let face=cos(a)
  // Eyes are cut out of the projected cloud below.
  let light=max(0,face*.6-sin(a)*.54+(.39-v)*1.4+.25*cos(phase)*t)
  let grain=random(),dust=pow(random(),12)*(.07+t**2)*184
  let scatter=dust*(random()-.27)
  x+=scatter+random()*2;y+=dust*(random()-.5)
  let px=484+x-.105*y,py=496+y+.105*x
  let opacity=(.16+.52*light)*(face<0?.16:1)*(1-.47*t)*(.4+grain)*(.9+.1*cos(v*750))
  if(grain>.985)opacity=.87
  let sz=grain>.991?2.8:grain>.85?1.9:1.35
  g.globalAlpha=min(1,opacity)
  g.fillRect(px,py,sz,sz)
  if(i%11===0)cloud.push([px,py,random(),opacity])
 }
 g.globalAlpha=1
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 // Cache the face so tracking only redraws a small region of the cloud.
 const home=document.getElementById('home')
 const patch=document.createElement('canvas')
 patch.width=350;patch.height=210
 patch.getContext('2d').drawImage(canvas,200,295,350,210,0,0,350,210)
 let x=0,y=0,tx=0,ty=0,frameId=0,blink=-1000,last=0,near=false,idle
 function faceAt(height){
  g.clearRect(200,295,350,210)
  g.drawImage(patch,200,295)
  g.save()
  g.globalCompositeOperation='destination-out'
  for(const a of [-.605,-.015]){
   const angle=a+x*.16
   const dx=235*sin(angle)-44,dy=-76+y*26
   g.beginPath()
   g.ellipse(484+dx-.105*dy,496+dy+.105*dx,19*cos(angle),42*height,.105,0,2*PI)
   g.fill()
  }
  g.restore()
 }
 function tick(now){
  frameId=0
  const blend=1-Math.exp(-min(40,now-last)/120)
  last=now
  x+=(tx-x)*blend;y+=(ty-y)*blend
  const phase=(now-blink)/205
  const blinking=phase>=0&&phase<1
  faceAt(blinking?1-.94*sin(PI*phase)**2:1)
  canvas.style.translate=(x*2.4)+'% '+(y*1.7)+'%'
  canvas.style.rotate=(x*3.2)+'deg'
  if(blinking||abs(x-tx)+abs(y-ty)>.002)wake()
 }
 function wake(){if(!frameId)frameId=requestAnimationFrame(tick)}
 function rest(){
  clearTimeout(idle)
  tx=ty=0;near=false
  if(reduce.matches||home.hidden){
   cancelAnimationFrame(frameId);frameId=0;x=y=0;blink=-1000
   canvas.style.translate=canvas.style.rotate='';faceAt(1)
  }else wake()
 }
 window.addEventListener('pointermove',e=>{
  if(reduce.matches||home.hidden||e.pointerType==='touch')return
  const box=canvas.parentNode.getBoundingClientRect()
  const u=(e.clientX-box.left-box.width*.4)/box.height
  const v=(e.clientY-box.top-box.height*.4)/box.height
  tx=Math.tanh(u*2.6);ty=Math.tanh(v*2.4)
  const inside=u*u+v*v<.047
  const now=performance.now()
  if(inside&&!near&&now-blink>1600)blink=now
  near=inside
  clearTimeout(idle);idle=setTimeout(rest,2800)
  wake()
 },{passive:true})
 document.documentElement.addEventListener('pointerleave',rest)
 window.addEventListener('blur',rest)
 reduce.addEventListener('change',rest)
 new MutationObserver(rest).observe(home,{attributes:true,attributeFilter:['hidden']})
 faceAt(1)
 window.dissolve=()=>{
  if(reduce.matches)return
  const c=document.createElement('canvas'),ctx=c.getContext('2d')
  c.className='dissolve';c.width=c.height=500;c.setAttribute('aria-hidden','true')
  document.body.append(c)
  const start=performance.now()
  function frame(now){
   const t=min(1,(now-start)/1450)
   if(t===1){c.remove();return}
   ctx.clearRect(0,0,500,500)
   ctx.globalAlpha=max(0,1-t*3);ctx.drawImage(canvas,0,0,500,500)
   ctx.fillStyle='#fff'
   for(let [x,y,s,b] of cloud){
    let d=max(0,t*1.7-.32*(1-x/1000)-.25*s)
    ctx.globalAlpha=min(1,b*2)*max(0,1-d)
    ctx.fillRect(x/2+d*d*(280+200*s),y/2+sin(s*80)*125*d-130*d*d,1.6,1.6)
   }
   requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
 }
})()
