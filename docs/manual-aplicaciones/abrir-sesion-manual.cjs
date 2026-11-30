const {chromium}=require('C:/Users/mauro/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
(async()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'lasierra-manual-'));
 const context=await chromium.launchPersistentContext(profile,{headless:false,viewport:null,args:['--remote-debugging-port=9223','--remote-debugging-address=127.0.0.1','--start-maximized'],serviceWorkers:'block'});
 await context.route('**/*',async route=>{
  const request=route.request();const url=new URL(request.url());
  if(url.hostname==='lasierra360.hswaretecnologia.com'&&!['GET','HEAD','OPTIONS'].includes(request.method())&&!/^\/api\/(?:auth\/)?(?:login|logout)$/.test(url.pathname)) return route.abort('blockedbyclient');
  return route.continue();
 });
 const page=context.pages()[0]||await context.newPage();
 await page.goto('https://lasierra360.hswaretecnologia.com/login',{waitUntil:'domcontentloaded',timeout:30000});
 console.log('Navegador listo. Inicia sesión en la ventana; captura en modo de consulta. Puerto local 9223.');
 const fin=Date.now()+30*60*1000;let anterior='';
 while(Date.now()<fin&&context.pages().length){
  try{const sesion=await page.evaluate(async()=>{try{return await(await fetch('/api/session')).json()}catch{return {authenticated:false}}});const estado=sesion.authenticated?'Sesión autorizada: '+sesion.user?.rol:'Esperando inicio de sesión';if(estado!==anterior){console.log(estado);anterior=estado;}}catch{}
  await new Promise(r=>setTimeout(r,5000));
 }
 await context.close();
})().catch(e=>{console.error(e.message);process.exitCode=1});
