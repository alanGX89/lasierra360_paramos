// node --test tests/vistas-cargas.unit.cjs — sin .env, servidor ERP ni PostgreSQL.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const leer = archivo => fs.readFileSync(path.join(__dirname, '..', archivo), 'utf8');
const nav = leer('src/frontend/js/navigation.js');
const extraer = (texto, desde, hasta) => texto.slice(texto.indexOf(desde), texto.indexOf(hasta));
const diferida = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return { promise, resolve, reject }; };
function entorno() {
    const cont = { isConnected:true, innerHTML:'', querySelectorAll:()=>[] };
    const c = { console, URLSearchParams, setTimeout, clearTimeout, _navSeq:0, currentView:'inicio',
        _vistaCargadaOk:false, _vistaEntradaTs:0, _ignoreNextHashChange:false, _vistasVivas:new Map(),
        VISTA_VIVA_MAX_MS:300000, _basePath:'', location:{hash:''}, localStorage:{setItem(){},getItem(){return null;}},
        sessionStorage:{getItem(){return '1';}}, _guardarVistaViva(){},
        document:{getElementById:id=>id==='app-content'?cont:null,querySelectorAll:()=>[]},
        fetch:()=>{throw new Error('Petición inesperada');} };
    c.window=c; vm.createContext(c);
    vm.runInContext(extraer(nav, 'let _vistaPendiente', 'let _ignoreNextHashChange') + '\n' +
        extraer(nav, 'async function navigateTo(', 'async function loadView(') + '\n' +
        extraer(nav, 'async function loadPartialView(', 'async function loadOrdenNueva('),c);
    return {c,cont};
}
test('una respuesta de vista anterior no sobrescribe la pantalla activa',async()=>{
    const {c,cont}=entorno(), a=diferida(), b=diferida();
    c.fetch=url=>url.includes('anterior')?a.promise:b.promise;
    c.loadView=(view,root)=>c.loadPartialView(view,root);
    const p=c.navigateTo('anterior'), q=c.navigateTo('actual');
    b.resolve({ok:true,text:async()=>'ACTUAL'});await q;
    a.resolve({ok:true,text:async()=>'ANTERIOR'});await p;
    assert.equal(cont.innerHTML,'ACTUAL');
    assert.ok(c.diagnosticoVistas().some(e=>e.evento==='respuesta-anterior-omitida'));
});
test('una respuesta de error atrasada tampoco reemplaza la vista nueva',async()=>{
    const {c,cont}=entorno(), a=diferida();
    c.fetch=url=>url.includes('anterior')?a.promise:Promise.resolve({ok:true,text:async()=>'ACTUAL'});
    c.loadView=(view,root)=>c.loadPartialView(view,root);
    const p=c.navigateTo('anterior');await c.navigateTo('actual');a.reject(new Error('Fallo atrasado'));await p;
    assert.equal(cont.innerHTML,'ACTUAL');
});
test('doble toque de menú no reinicia una carga ni la vista ya abierta',async()=>{
    const {c,cont}=entorno(), d=diferida();let cargas=0;
    c.loadView=async()=>{cargas++;await d.promise;cont.innerHTML='FORMULARIO';};
    const p=c.navigateTo('actual',{reusar:true});await c.navigateTo('actual',{reusar:true});
    assert.equal(cargas,1);d.resolve();await p;
    cont.innerHTML='FORMULARIO CON CAMBIOS';await c.navigateTo('actual',{reusar:true});
    assert.equal(cargas,1);assert.equal(cont.innerHTML,'FORMULARIO CON CAMBIOS');
    // La actualización explícita sigue disponible.
    await c.navigateTo('actual');assert.equal(cargas,2);
});
function inventario() {
    const {c,cont}=entorno(), lista={isConnected:true,innerHTML:''};
    c.document.getElementById=id=>id==='ig-lista'?lista:id==='app-content'?cont:null;
    vm.runInContext(leer('src/frontend/js/inventario-general.js'),c);
    const pendientes=[];
    c.fetch=()=>{const d=diferida();pendientes.push(d);return d.promise;};
    const responder=(i,items)=>pendientes[i].resolve({ok:true,json:async()=>({data:items})});
    const item=articulo=>({id:1,articulo,codigo:'PRUEBA',categoria:'Prueba',categoria_color:'#000000',categoria_icono:'fa-box',estado:'Usado',cantidad:1});
    return {c,lista,responder,item};
}
test('inventario mantiene los resultados del filtro más reciente',async()=>{
    const {c,lista,responder,item}=inventario();
    const p=c.igCargarLista(),q=c.igCargarLista();
    responder(1,[item('RECIENTE')]);await q;responder(0,[item('ANTERIOR')]);await p;
    assert.ok(lista.innerHTML.includes('RECIENTE'));assert.ok(!lista.innerHTML.includes('ANTERIOR'));
});
test('inventario ignora respuestas al abandonar la vista',async()=>{
    const {c,lista,responder,item}=inventario();
    const p=c.igCargarLista();c._navSeq++;responder(0,[item('ATRASADO')]);await p;
    assert.equal(lista.innerHTML,'');
});
test('limpiar filtros no reconstruye toda la pantalla de inventario',()=>{
    const {c,lista}=inventario();let cargas=0;
    c._igRenderKpis=()=>{};c._igRenderChips=()=>{};c.igCargarLista=()=>{cargas++;};
    c.loadInventarioGeneral=()=>{throw new Error('No debe reconstruir el módulo');};
    lista.innerHTML='LISTADO';c.igLimpiarFiltros();assert.equal(cargas,1);assert.equal(lista.innerHTML,'LISTADO');
});
test('planificación conserva la última campaña aunque otra respuesta llegue después',async()=>{
    const {c,cont}=entorno(), pendientes=[];
    c._pd={campania:1};c._pdApi=()=>{const d=diferida();pendientes.push(d);return d.promise;};
    c._pdSelectorCampania=()=>'';c._pdPuede=()=>false;c._pdCabecera=()=>'';c._PD_CSS='';
    c._pdAviso=()=>{};c.PlanMapa={desmontar(){}};
    vm.runInContext(leer('src/frontend/js/produccion-plan.js'),c);
    vm.runInContext('_pm.cont = document.getElementById("app-content");',c);
    c._pmPintar=()=>{};
    const p=c._pmCargar();c._pd.campania=2;const q=c._pmCargar();
    pendientes[1].resolve({id:2});await q;pendientes[0].resolve({id:1});await p;
    assert.equal(vm.runInContext('_pm.plan.id',c),2);
});
