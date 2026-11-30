// Smoke test manual con Chrome, API simulada y sin conexión a PostgreSQL.
// node tests/plan-boceto.browser.cjs
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const raiz = path.resolve(__dirname, '..');
let guardado = null;
const escrituras = [];
const ctx = { campanias: [{ id: 1, codigo: 'PRUEBA', nombre: 'Prueba aislada', activa: true }],
    lotes: [{ id: 1, nombre: 'A1' }, { id: 2, nombre: 'A2' }], variedades: [{ cultivo: 'Soya', nombre: 'Variedad de prueba' }],
    puede: { plan_ver: true, plan_editar: true }, catalogos: {}, tractores: [] };
const coordenadas = [[-63.18,-17.78],[-63.17,-17.78],[-63.17,-17.77],[-63.18,-17.77]];
const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<link rel="stylesheet" href="https://unpkg.com/@geoman-io/leaflet-geoman-free@latest/dist/leaflet-geoman.css">
<link rel="stylesheet" href="/src/frontend/css/produccion-plan-mapa.css">
<style>body{font:14px system-ui;margin:12px}.pd-btn{border:1px solid #cbd5e1;padding:8px;border-radius:8px;cursor:pointer}.pd-btn.primario{background:#166534;color:white}.pd-btn:disabled{opacity:.5}.pd-form{display:grid;gap:12px;grid-template-columns:1fr 1fr}.pd-fondo{position:fixed;inset:0;background:#0006;z-index:10000;display:grid;place-items:center}.pd-ventana{background:white;padding:20px;max-width:90vw}.pd-v-pie{padding:12px;display:flex;gap:10px}.pd-x{float:right}</style>
<div id="root"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script src="https://unpkg.com/@geoman-io/leaflet-geoman-free@latest/dist/leaflet-geoman.min.js"></script>
<script src="https://unpkg.com/@turf/turf@6.5.0/turf.min.js"></script>
<script src="/src/frontend/js/produccion.js"></script>
<script src="/src/frontend/js/aplicacion-mapa.js"></script>
<script src="/src/frontend/js/produccion-plan-mapa.js"></script>
<script src="/src/frontend/js/produccion-plan.js"></script>
<script>window.showToast=(m)=>console.log(m);_pd.ctx=${JSON.stringify(ctx)};_pd.campania=1;loadPlanCampania(document.getElementById('root'));</script></html>`;
const server = http.createServer((req, res) => {
    const send = x => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(x)); };
    if (req.url === '/') { res.setHeader('Content-Type','text/html'); res.end(html); return; }
    if (req.url === '/api/produccion/planes/1/boceto') {
        if (req.method === 'GET') return send({ success: true, data: guardado });
        if (req.method !== 'PUT') { res.statusCode=405; return send({success:false}); }
        let b=''; req.on('data', c=>b+=c); req.on('end',()=>{
            const d=JSON.parse(b); escrituras.push(req.url);
            if (d.revision !== (guardado?.revision || 0)) { res.statusCode=409; return send({success:false,error:'Conflicto'}); }
            guardado={revision:d.revision+1,contenido:{mapa:d.mapa,notas:d.notas},actualizado_por:'Prueba',updated_at:new Date().toISOString()};
            send({success:true,data:guardado});
        }); return;
    }
    if (req.method !== 'GET') { res.statusCode = 500; return send({ error:'Escritura fuera del boceto' }); }
    if (req.url === '/api/produccion/planes/1') return send({success:true,data:null});
    if (req.url === '/api/mapas/tiles') return send({success:true,data:[]});
    if (req.url === '/api/mapas/lotes/todos') return send({ data:[{id:1,nombre:'A1',coordenadas,metadatos:{area_ha:120}},
        {id:2,nombre:'A2',coordenadas:coordenadas.map(([x,y])=>[x+.012,y]),metadatos:{area_ha:120}}] });
    const archivo = path.resolve(raiz, '.' + req.url.split('?')[0]);
    if (!archivo.startsWith(raiz + path.sep) || !fs.existsSync(archivo)) { res.statusCode=404; res.end(); return; }
    res.setHeader('Content-Type', archivo.endsWith('.js')?'text/javascript':archivo.endsWith('.css')?'text/css':'text/plain');
    fs.createReadStream(archivo).pipe(res);
});
const esperar = ms => new Promise(r=>setTimeout(r,ms));

(async()=>{
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const profile=fs.mkdtempSync(path.join(os.tmpdir(),'plan-boceto-chrome-'));
    const chrome=process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
    const proc=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
    let ws;
    try {
        let stderr='';proc.stderr.on('data',c=>stderr+=c);
        for(let i=0;i<100&&!stderr.includes('DevTools listening');i++)await esperar(100);
        const browserUrl=stderr.match(/ws:\/\/127\.0\.0\.1:(\d+)\//);
        assert.ok(browserUrl,'Chrome no abrió DevTools: '+stderr.slice(-600));
        const target=await (await fetch(`http://127.0.0.1:${browserUrl[1]}/json/new?about:blank`,{method:'PUT'})).json();
        ws=new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
        let n=0;const pendientes=new Map(), errores=[];
        ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pendientes.get(m.id);pendientes.delete(m.id);if(m.error)p.reject(m.error);else p.resolve(m.result);}
            if(m.method==='Runtime.exceptionThrown')errores.push(JSON.stringify(m.params.exceptionDetails));};
        const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++n;pendientes.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
        const evaluar=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||'Error JS');return r.result.value;};
        await cdp('Runtime.enable');await cdp('Page.enable');
        await cdp('Emulation.setDeviceMetricsOverride',{width:1024,height:1366,deviceScaleFactor:1,mobile:false});
        await cdp('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});
        let listo=false;
        for(let i=0;i<180;i++){if(await evaluar('!!document.querySelector("[data-ficha]")')){listo=true;break;}await esperar(250);}
        assert.ok(listo,JSON.stringify({errores,contenido:await evaluar('document.body.innerText.slice(-1400)')}));
        assert.equal(await evaluar('document.querySelectorAll("[data-ficha]").length'),4);
        assert.equal(await evaluar('document.documentElement.scrollWidth <= innerWidth'),true,'Overflow horizontal en tablet');
        // Eventos de ratón reales sobre el mapa: asigna el lote y luego prueba deshacer/rehacer.
        await evaluar('document.querySelector("[data-tool=lote]").click()');
        await evaluar('document.querySelector(".pm-mapa-lienzo").scrollIntoView({block:"center"})');
        await esperar(400);
        // Ubica el polígono SVG del lote y envía un clic DOM con coordenadas de pantalla.
        const rect=await evaluar(`(()=>{const r=document.querySelector('.pm-mapa-lienzo path.leaflet-interactive').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
        await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:rect.x,y:rect.y,button:'left',clickCount:1});
        await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:rect.x,y:rect.y,button:'left',clickCount:1});
        await esperar(150);
        assert.equal(await evaluar('document.querySelector("[data-resumen]").innerText.includes("1 lotes")'),true,'No se pintó el lote');
        await evaluar('document.querySelector("[data-accion=deshacer]").click()');
        assert.equal(await evaluar('document.querySelector("[data-resumen]").innerText.includes("0 lotes")'),true);
        await evaluar('document.querySelector("[data-accion=rehacer]").click()');
        await evaluar('document.querySelector("[data-accion=editar]").click()');
        await evaluar(`document.querySelector('.pd-fondo [name=variedad]').value='Variedad tablet'; document.querySelector('.pd-fondo [name=tipo_semilla]').value='Certificada'; document.querySelector('.pd-v-pie button:last-child').click()`);
        await esperar(100);
        assert.ok(await evaluar('document.querySelector("[data-elegida]").textContent.includes("Variedad tablet")'));
        await evaluar('document.querySelector("[data-accion=guardar]").click()');
        for(let i=0;i<40&&!guardado;i++)await esperar(100);
        assert.ok(guardado,'No se guardó');
        assert.equal(guardado.contenido.mapa.formas.length,1);
        assert.equal(guardado.contenido.mapa.recetas[0].tipo_semilla,'Certificada');
        await esperar(150);
        await evaluar('PlanMapa.desmontar(); PlanMapa.montar(document.getElementById("pm-boceto-inicial"),1)');
        assert.ok(await evaluar('document.querySelector("[data-elegida]").textContent.includes("Variedad tablet")'));
        assert.ok(await evaluar('document.querySelector("[data-resumen]").textContent.includes("1 lotes")'));
        const shot=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
        const destino=path.join(os.tmpdir(),'plan-boceto-tablet.png');fs.writeFileSync(destino,Buffer.from(shot.data,'base64'));
        await cdp('Emulation.setDeviceMetricsOverride',{width:768,height:1024,deviceScaleFactor:1,mobile:false});
        await esperar(100);
        assert.equal(await evaluar('document.documentElement.scrollWidth <= innerWidth'),true,'Overflow a 768px');
        await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
        await evaluar('document.querySelector("[data-accion=encuadrar]").click();document.querySelector("[data-tool=lote]").click();document.querySelector(".pm-mapa-lienzo").scrollIntoView({block:"center"})');
        await esperar(250);
        const toque=await evaluar(`(()=>{const r=document.querySelectorAll('.pm-mapa-lienzo path.leaflet-interactive')[1].getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
        await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:toque.x,y:toque.y}]});
        await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await esperar(350);
        assert.ok(await evaluar('document.querySelector("[data-resumen]").textContent.includes("2 lotes")'),'No se pintó mediante toque');
        await evaluar('document.querySelector("[data-accion=deshacer]").click()');
        // Programa Maestro existente: cambiar de pestaña conserva las notas sin guardar.
        await evaluar(`_pm.plan={id:1,estado:'aprobado',aprobado_por:'Gerencia',aprobado_en:new Date().toISOString(),totales:{},lotes:[],precios:{},tipo_cambio:6.96,indice:[]};_pm.pestana='mapa';_pmPintar()`);
        for(let i=0;i<40;i++){if(await evaluar('!!document.querySelector("[data-ficha]")'))break;await esperar(50);}
        await evaluar(`document.querySelector('[name=notas]').value='Idea sin guardar';document.querySelector('[name=notas]').dispatchEvent(new Event('input'));_pm.pestana='indice';_pmPintar();_pm.pestana='mapa';_pmPintar()`);
        for(let i=0;i<40;i++){if(await evaluar('!!document.querySelector("[data-ficha]")'))break;await esperar(50);}
        assert.equal(await evaluar('document.querySelector("[name=notas]").value'),'Idea sin guardar');
        assert.equal(await evaluar('document.querySelector("[data-accion=editar]").disabled'),false,'El boceto debe ser ajustable aunque el plan esté aprobado');
        await evaluar('_pd.ctx.puede.plan_editar=false;PlanMapa.desmontar();PlanMapa.montar(document.getElementById("pm-pestana"),1)');
        assert.equal(await evaluar('document.querySelector("[data-accion=guardar]").disabled'),true);
        assert.equal(await evaluar('document.querySelector("[data-tool=lote]").disabled'),true);
        assert.equal(escrituras.length,1);
        assert.deepEqual(errores,[]);
        console.log(JSON.stringify({resultado:'OK',pruebas:['tablet 1024/768 sin overflow','pintar lote con mouse y toque','deshacer/rehacer','editar variedad/semilla','guardar/recargar','cambiar pestaña conserva cambios','boceto ajustable con plan aprobado','solo consulta','sin escrituras en otros módulos'],captura:destino},null,2));
    } finally {ws?.close();proc.kill();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
