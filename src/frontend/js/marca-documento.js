/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MARCA DE LOS DOCUMENTOS IMPRIMIBLES (HTML) — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * El mismo recuadro de control que los PDF del servidor (MarcaDocumento.js), para
 * las ventanas que se imprimen desde el navegador:
 *   logo de Río Verde | título y subtítulo | código, revisión y vigencia
 * y el pie "Generado con LaSierra360". Los códigos vienen de /api/documentos/formatos.
 */

const _MARCA_LOGO = '/public/assets/images/rio-verde-logo.png';
const _MARCA_ICONO = '/public/assets/images/lasierra360-icono.png';
let _marcaFormatos = null;

/** Trae el catálogo de formatos una vez (si falla, los documentos salen con "en trámite") */
function cargarFormatosDocumentos() {
    if (_marcaFormatos) return Promise.resolve(_marcaFormatos);
    return fetch('/api/documentos/formatos', { credentials: 'include' })
        .then(r => (r.ok ? r.json() : null))
        .then(j => { _marcaFormatos = (j && j.data && j.data.formatos) || {}; return _marcaFormatos; })
        .catch(() => { _marcaFormatos = {}; return _marcaFormatos; });
}

/** Estilos del recuadro (para el <head> de la ventana que se imprime) */
function estilosMarcaDocumento() {
    return '<style>' +
        '.md-cab{display:grid;grid-template-columns:190px 1fr 190px;border:1px solid #9ca3af;margin:0 0 14px;font-family:Arial,Helvetica,sans-serif}' +
        '.md-cab>div{padding:8px 10px;display:flex;flex-direction:column;justify-content:center}' +
        '.md-cab .md-logo{border-right:1px solid #9ca3af;align-items:center}.md-cab .md-logo img{max-width:170px;max-height:46px}' +
        '.md-cab .md-tit{text-align:center;align-items:center}.md-cab .md-tit b{color:#0f3a12;font-size:15px;text-transform:uppercase;letter-spacing:.3px}' +
        '.md-cab .md-tit span{color:#1f2937;font-size:12px;margin-top:3px}' +
        '.md-cab .md-ctrl{border-left:1px solid #9ca3af;padding:0}.md-cab .md-ctrl div{display:flex;justify-content:space-between;gap:6px;padding:4px 8px;font-size:10.5px;border-top:1px solid #e5e7eb}' +
        '.md-cab .md-ctrl div:first-child{border-top:none}.md-cab .md-ctrl span{color:#6b7280}.md-cab .md-ctrl b{color:#111827}.md-cab .md-ctrl b.pend{color:#b45309}' +
        '.md-pie{display:flex;align-items:center;gap:6px;font-size:10px;color:#6b7280;font-family:Arial,Helvetica,sans-serif}.md-pie img{width:12px;height:12px}' +
        '.md-pie b{color:#374151}.md-pie b i{color:#5a9e00;font-style:normal}' +
        '</style>';
}

/** Recuadro de control. formato: clave del catálogo ('OA', 'INFORME_CONSOLIDADO', …) */
function cabeceraDocumentoHtml(formato, titulo, subtitulo) {
    const f = (_marcaFormatos && _marcaFormatos[formato]) || {};
    const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const origen = window.location.origin;
    const vigente = f.fecha ? String(f.fecha).split('-').reverse().join('/') : '—';
    return '<div class="md-cab">' +
        '<div class="md-logo"><img src="' + origen + _MARCA_LOGO + '" alt="Río Verde"></div>' +
        '<div class="md-tit"><b>' + esc(titulo || f.titulo || '') + '</b>' + (subtitulo ? '<span>' + esc(subtitulo) + '</span>' : '') + '</div>' +
        '<div class="md-ctrl"><div><span>Código:</span><b class="' + (f.codigo ? '' : 'pend') + '">' + esc(f.codigo || 'en trámite') + '</b></div>' +
        '<div><span>Revisión:</span><b>' + esc(f.revision != null ? f.revision : 0) + '</b></div>' +
        '<div><span>Vigente desde:</span><b>' + esc(vigente) + '</b></div></div>' +
        '</div>';
}

/** Pie discreto: el sistema que lo generó */
function pieDocumentoHtml(texto) {
    return '<span class="md-pie"><img src="' + window.location.origin + _MARCA_ICONO + '" alt="">Generado con <b>LaSierra<i>360</i></b>' +
        (texto ? ' · ' + String(texto).replace(/</g, '&lt;') : '') + '</span>';
}

window.cargarFormatosDocumentos = cargarFormatosDocumentos;
window.estilosMarcaDocumento = estilosMarcaDocumento;
window.cabeceraDocumentoHtml = cabeceraDocumentoHtml;
window.pieDocumentoHtml = pieDocumentoHtml;
// El catálogo se trae apenas carga la página, para que las ventanas de impresión lo tengan listo
cargarFormatosDocumentos();
