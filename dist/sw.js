const key='ghostprint-1.0.0',assets=['./','index.html','app.js','engine.js','rewrite.js','pdf.js','pdf.min.mjs','pdf.worker.min.mjs','pdf-lib.min.js','zip.js','piexif.js','heic.js','exifr.js','style.css','ghost.js','tour.js','sample.jpg','geist.woff2','italic.woff2','icon.svg','manifest.webmanifest','licenses.txt','support-flower.svg','favicon.ico']
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(assets))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(names=>Promise.all(names.filter(n=>n.startsWith('ghostprint-')&&n!==key).map(n=>caches.delete(n))))))
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET'&&assets.some(p=>new URL(p,self.registration.scope).href===e.request.url))e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)))
})
