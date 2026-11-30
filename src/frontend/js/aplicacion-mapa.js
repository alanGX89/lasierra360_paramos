/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MAPA DE APLICACIÓN REAL (as-applied) — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Herramientas para que quien ejecutó la orden marque dónde aplicó cada RECETA
 * de tanque (mezcla de productos con su dosis y caudal), igual que en el papel
 * cada color de resaltador es una mezcla:
 *
 *   Navegar · Polígono · Rectángulo · Pincel (franja del equipo) · Lote completo
 *   Partir lote (línea de corte o partes iguales) · Pedazo (pinta un pedazo de un toque)
 *   Editar vértices · Recortar · Borrar · Deshacer / Rehacer · Limpiar
 *
 * Al cerrar una forma se detectan los lotes que toca: "A3P 12,40 ha · B3 8,10 ha".
 * Las hectáreas por lote y receta salen del dibujo, pero el técnico puede
 * escribir las reales (pérdida de máquina, cabeceras): esas mandan.
 *
 * Las hectáreas se calculan con Turf.js sobre la geometría real:
 *   - las formas de una misma receta se UNEN (dos pasadas encima no suman doble)
 *   - se recortan contra los lotes: lo que cae fuera se informa aparte
 * Depende de Leaflet, Leaflet-Geoman y Turf 6.x (cargados en erp.html).
 */
'use strict';

(function (global) {

    const TANQUE = '__tanque__';   // formato antiguo: "todo el tanque"
    // Colores de resaltador para recetas y áreas (contrastan con el fondo claro del mapa)
    const PALETA = ['#16a34a', '#ca8a04', '#0ea5e9', '#db2777', '#7c3aed', '#ea580c', '#2563eb', '#dc2626', '#0d9488', '#475569'];
    const M2_POR_HA = 10000;

    // ─── Geometría pura (sin Leaflet; se puede probar en Node con Turf) ─────────

    const haDe = (turf, f) => (f ? turf.area(f) / M2_POR_HA : 0);

    function unir(turf, features) {
        let acc = null;
        for (const f of features) {
            if (!f) continue;
            try { acc = acc ? (turf.union(acc, f) || acc) : f; } catch (_) { /* geometría inválida: se omite */ }
        }
        return acc;
    }

    function intersectar(turf, a, b) {
        if (!a || !b) return null;
        try { return turf.intersect(a, b); } catch (_) { return null; }
    }

    function cajasSeTocan(b1, b2) {
        return !(b1[2] < b2[0] || b2[2] < b1[0] || b1[3] < b2[1] || b2[3] < b1[1]);
    }

    // ─── Partir lotes en pedazos ───────────────────────────────────────────────
    const MODOS_PIEZAS = ['partir', 'pedazo', 'dividir'];   // herramientas que muestran los pedazos
    const CORTE_M = 0.05;          // ancho de la franja que separa los pedazos (5 cm: no cambia las ha)
    const PIEZA_MIN_HA = 0.005;    // pedazos más chicos (50 m²) son restos de borde: no se muestran

    /**
     * Líneas que parten un polígono en n partes de igual superficie, cortando
     * de través a su lado largo (los lotes son franjas: el corte va "de ancho").
     * El lado largo sale del eje principal de sus vértices; cada corte se ubica
     * por búsqueda binaria hasta que la parte tenga 1/n del área.
     * @returns {Array} LineString features (n − 1 líneas)
     */
    function lineasPartesIguales(turf, poligono, n) {
        const anillo = (poligono.geometry.type === 'Polygon' ? poligono.geometry.coordinates[0] : poligono.geometry.coordinates[0][0]) || [];
        if (anillo.length < 4 || n < 2) return [];
        // Plano local en metros (alcanza para un lote)
        const [lon0, lat0] = anillo[0];
        const kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110540;
        const aXY = ([lo, la]) => [(lo - lon0) * kx, (la - lat0) * ky];
        const aLL = ([x, y]) => [lon0 + x / kx, lat0 + y / ky];
        const pts = anillo.map(aXY);
        // Eje principal (componente principal de los vértices)
        const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
        let sxx = 0, syy = 0, sxy = 0;
        pts.forEach(([x, y]) => { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); });
        const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
        const u = [Math.cos(ang), Math.sin(ang)], v = [-u[1], u[0]];
        const proy = (p, eje) => (p[0] - mx) * eje[0] + (p[1] - my) * eje[1];
        const tu = pts.map(p => proy(p, u)), tv = pts.map(p => proy(p, v));
        const t0 = Math.min(...tu), t1 = Math.max(...tu);
        const L = (Math.max(...tv) - Math.min(...tv)) + (t1 - t0) + 100;   // de sobra para cruzar todo
        const punto = (t, s) => aLL([mx + u[0] * t + v[0] * s, my + u[1] * t + v[1] * s]);
        // Semiplano "hasta t" como un rectángulo enorme
        const hasta = (t) => turf.polygon([[punto(t0 - L, -L), punto(t, -L), punto(t, L), punto(t0 - L, L), punto(t0 - L, -L)]]);
        const total = turf.area(poligono);
        const areaHasta = (t) => { const i = intersectar(turf, poligono, hasta(t)); return i ? turf.area(i) : 0; };
        const lineas = [];
        for (let k = 1; k < n; k++) {
            const meta = total * k / n;
            let lo = t0, hi = t1;
            for (let it = 0; it < 40; it++) {
                const mid = (lo + hi) / 2;
                if (areaHasta(mid) < meta) lo = mid; else hi = mid;
            }
            const t = (lo + hi) / 2;
            lineas.push(turf.lineString([punto(t, -L), punto(t, L)]));
        }
        return lineas;
    }

    /** Máquina de un área: del catálogo (por id) o escrita a mano ('' = sin indicar) */
    function claveMaquina(f) {
        const t = (f && f.trabajo) || {};
        if (t.maquina_id) return 'id:' + t.maquina_id;
        return t.maquina ? 'txt:' + String(t.maquina).trim().toLowerCase() : '';
    }

    /**
     * Hectáreas dibujadas por receta y por lote.
     * @param {Array} formas  [{ id, receta, feature }]
     * @param {Array} lotes   [{ id, nombre, feature, ha }]
     * @param {Array} recetas [{ id }]
     * @returns {{ porReceta: {rid: ha}, porLote: [{ id, nombre, haLote, haAplicada, recetas, haPorReceta }], totalHa, fueraHa, haDibujadaRecetas }}
     */
    function calcularResumen(turf, formas, lotes, recetas) {
        const lotesConCaja = lotes.filter(l => l.feature).map(l => ({ ...l, caja: turf.bbox(l.feature) }));
        const recortarALotes = (union) => {
            if (!union) return { dentro: 0, fuera: 0, porLote: {} };
            const total = haDe(turf, union);
            if (!lotesConCaja.length) return { dentro: total, fuera: 0, porLote: {} };
            const caja = turf.bbox(union);
            const porLote = {};
            let dentro = 0;
            for (const l of lotesConCaja) {
                if (!cajasSeTocan(caja, l.caja)) continue;
                const ha = haDe(turf, intersectar(turf, union, l.feature));
                if (ha > 0.0001) { porLote[l.id] = ha; dentro += ha; }
            }
            return { dentro, fuera: Math.max(0, total - dentro), porLote };
        };

        const porReceta = {};
        const lotesPorReceta = {};
        for (const r of recetas) {
            const rid = String(r.id);
            const res = recortarALotes(unir(turf, formas.filter(f => String(f.receta) === rid).map(f => f.feature)));
            porReceta[rid] = lotesConCaja.length ? res.dentro : res.dentro + res.fuera;
            lotesPorReceta[rid] = res.porLote;
        }

        // Por máquina (para pagar las alquiladas por hectárea)
        const maquinas = {};
        for (const k of [...new Set(formas.map(claveMaquina))]) {
            const res = recortarALotes(unir(turf, formas.filter(f => claveMaquina(f) === k).map(f => f.feature)));
            maquinas[k] = { ha: lotesConCaja.length ? res.dentro : res.dentro + res.fuera, porLote: res.porLote };
        }

        const todo = recortarALotes(unir(turf, formas.map(f => f.feature)));
        const porLote = lotesConCaja
            .filter(l => todo.porLote[l.id])
            .map(l => {
                const haPorReceta = {};
                for (const rid of Object.keys(lotesPorReceta)) {
                    const ha = lotesPorReceta[rid][l.id] || 0;
                    if (ha > 0.0001) haPorReceta[rid] = ha;
                }
                return { id: l.id, nombre: l.nombre, haLote: l.ha, haAplicada: todo.porLote[l.id], recetas: Object.keys(haPorReceta), haPorReceta };
            })
            .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));

        return {
            porReceta,
            maquinas,
            porLote,
            totalHa: lotesConCaja.length ? todo.dentro : todo.dentro + todo.fuera,
            fueraHa: lotesConCaja.length ? todo.fuera : 0
        };
    }

    const claveHa = (loteId, recetaId) => `${loteId}|${recetaId}`;

    /**
     * Cálculo agronómico del descargo:
     *   - ha de cada receta = Σ lotes (ha escrita a mano ?? ha dibujada)
     *   - por producto: ha = Σ ha de las recetas que lo llevan
     *                   teórico = Σ ha_receta × dosis_receta
     *                   dosis de receta = teórico / ha (ponderada si son varias)
     * El volumen aplicado NO sale de aquí: es lo que salió menos lo que vuelve.
     * @param {Object} resumen  salida de calcularResumen
     * @param {Array}  recetas  [{ id, productos: [{ id, dosis }] }]
     * @param {Object} haDeclaradas { 'loteId|recetaId': ha }
     */
    function calcularDescargo(resumen, recetas, haDeclaradas = {}) {
        const conLotes = resumen.porLote.length > 0;
        const haReceta = {};
        const porLote = resumen.porLote.map(l => {
            const haPorReceta = {};
            let total = 0;
            for (const rid of l.recetas) {
                const escrita = haDeclaradas[claveHa(l.id, rid)];
                const ha = escrita != null && escrita !== '' && !isNaN(escrita) ? Math.max(0, parseFloat(escrita)) : l.haPorReceta[rid];
                haPorReceta[rid] = ha;
                haReceta[rid] = (haReceta[rid] || 0) + ha;
                total += ha;
            }
            return { ...l, haEfectiva: total, haPorRecetaEfectiva: haPorReceta };
        });
        if (!conLotes) {
            for (const r of recetas) haReceta[String(r.id)] = resumen.porReceta[String(r.id)] || 0;
        }

        const porProducto = {};
        for (const r of recetas) {
            const ha = haReceta[String(r.id)] || 0;
            for (const p of r.productos || []) {
                const pid = String(p.id);
                const dosis = parseFloat(p.dosis) || 0;
                const acc = porProducto[pid] || (porProducto[pid] = { ha: 0, teorico: 0, recetas: [] });
                acc.ha += ha;
                acc.teorico += ha * dosis;
                if (ha > 0) acc.recetas.push({ id: String(r.id), ha, dosis });
            }
        }
        for (const acc of Object.values(porProducto)) acc.dosisReceta = acc.ha > 0 ? acc.teorico / acc.ha : null;

        const totalHa = conLotes ? porLote.reduce((s, l) => s + l.haEfectiva, 0) : Object.values(haReceta).reduce((s, h) => s + h, 0);
        // Dos recetas pintadas en el mismo lugar (no siempre es error: puede ser
        // una segunda pasada con otra mezcla) — se informa, no se bloquea
        const dibujadoRecetas = Object.values(resumen.porReceta).reduce((s, h) => s + h, 0);
        const solapeHa = Math.max(0, dibujadoRecetas - resumen.totalHa);

        // Ha por máquina: lo dibujado de cada máquina en el lote, escalado a las
        // ha reales escritas para ese lote
        const porMaquina = {};
        for (const [k, m] of Object.entries(resumen.maquinas || {})) {
            if (!conLotes) { porMaquina[k] = m.ha; continue; }
            porMaquina[k] = porLote.reduce((s, l) => {
                const dib = m.porLote[l.id] || 0;
                return s + (l.haAplicada > 0 ? dib * (l.haEfectiva / l.haAplicada) : 0);
            }, 0);
        }

        return { haReceta, porProducto, porLote, porMaquina, totalHa, solapeHa };
    }

    /** Desglose de una sola forma por lote, para el aviso al cerrarla */
    function desgloseForma(turf, feature, lotes) {
        const caja = turf.bbox(feature);
        const filas = [];
        let dentro = 0;
        for (const l of lotes) {
            if (!l.feature || !cajasSeTocan(caja, turf.bbox(l.feature))) continue;
            const ha = haDe(turf, intersectar(turf, feature, l.feature));
            if (ha > 0.0001) { filas.push({ nombre: l.nombre, ha }); dentro += ha; }
        }
        const total = haDe(turf, feature);
        return { filas: filas.sort((a, b) => b.ha - a.ha), total, fuera: lotes.length ? Math.max(0, total - dentro) : 0 };
    }

    /**
     * Pasa un mapa guardado (v3, o formas sueltas del formato anterior) a
     * { recetas, formas, haDeclaradas }. Las formas antiguas sin receta quedan
     * en la primera receta.
     */
    function normalizarMapa(guardado, recetasPorDefecto) {
        const g = guardado || {};
        const recetas = Array.isArray(g.recetas) && g.recetas.length ? g.recetas : (recetasPorDefecto || []);
        const primera = recetas[0] ? String(recetas[0].id) : null;
        const lista = Array.isArray(g) ? g : (g.formas || []);
        const vistas = new Set();
        const formas = lista
            .filter(f => f && f.feature && !vistas.has(f.id) && vistas.add(f.id))
            .map(f => {
                const { productos, ...resto } = f;
                return { ...resto, receta: f.receta != null ? String(f.receta) : primera };
            });
        return { recetas, formas, haDeclaradas: g.haDeclaradas || {} };
    }

    /** Lote con su polígono Turf a partir de coords [[lat, lng]] */
    function loteConFeature(turf, l) {
        if (l.feature) return l;
        return {
            ...l,
            feature: l.coords && l.coords.length >= 3
                ? turf.polygon([[...l.coords.map(([la, ln]) => [ln, la]), [l.coords[0][1], l.coords[0][0]]]])
                : null
        };
    }

    /**
     * Datos del anexo del descargo a partir del mapa guardado:
     * recetas con sus ha, ha por lote, cada área (n°, receta, lotes, fecha,
     * máquina, chofer) y el resumen por máquina.
     * @param {Object} guardado  mapa_aplicacion (v3) o formas antiguas
     * @param {Array}  lotes     [{ id, nombre, coords: [[lat,lng]], ha }]
     */
    function informeMapa(turf, guardado, lotes) {
        const m = normalizarMapa(guardado, [{ id: 'r1', nombre: 'Área aplicada', color: '#16a34a', productos: [] }]);
        const lotesF = (lotes || []).map(l => loteConFeature(turf, l)).filter(l => l.feature);
        const resumen = calcularResumen(turf, m.formas, lotesF, m.recetas);
        const descargo = calcularDescargo(resumen, m.recetas, m.haDeclaradas);
        const sinRepetir = (lista) => [...new Set(lista.filter(Boolean))];

        const areas = m.formas.map((f, i) => {
            const d = desgloseForma(turf, f.feature, lotesF);
            return { n: i + 1, id: f.id, receta: f.receta, tipo: f.tipo, color: f.color || null, lotes: d.filas, ha: d.total - d.fuera, trabajo: f.trabajo || {} };
        });

        const maquinas = Object.keys(resumen.maquinas).map(k => {
            const delGrupo = areas.filter(a => claveMaquina(m.formas[a.n - 1]) === k);
            const t = (delGrupo.find(a => a.trabajo && a.trabajo.maquina) || {}).trabajo || {};
            return {
                clave: k,
                maquina: t.maquina || 'Sin máquina indicada',
                propiedad: t.propiedad || '', proveedor: t.proveedor || '',
                choferes: sinRepetir(delGrupo.map(a => a.trabajo.chofer)),
                fechas: sinRepetir(delGrupo.map(a => a.trabajo.fecha)).sort(),
                areas: delGrupo.map(a => a.n),
                haDibujada: resumen.maquinas[k].ha,
                ha: descargo.porMaquina[k] || 0
            };
        }).sort((a, b) => (a.clave === '') - (b.clave === '') || b.ha - a.ha);

        return { recetas: m.recetas, formas: m.formas, haDeclaradas: m.haDeclaradas, lotes: lotesF, resumen, descargo, areas, maquinas };
    }

    // ─── Componente de mapa ───────────────────────────────────────────────────

    class MapaAplicacion {
        /**
         * @param {L.Map} map
         * @param {Object} opciones
         *   lotes: [{ id, nombre, coords: [[lat,lng]], ha, deLaOrden }]
         *   productos: [{ id, nombre, unidad }]
         *   recetas: [{ id, nombre, color, caudal, productos: [{ id, dosis }] }]
         *   soloLectura: boolean
         *   onCambio: (resumen) => void
         *   onAviso: (texto) => void   mensajes cortos (toast)
         */
        constructor(map, opciones = {}) {
            this.map = map;
            this.turf = global.turf;
            this.productos = opciones.productos || [];
            this.soloLectura = !!opciones.soloLectura;
            this.onCambio = opciones.onCambio || (() => {});
            this.onAviso = opciones.onAviso || (() => {});
            this.onHerramienta = opciones.onHerramienta || null;   // el mapa pide cambiar de herramienta (p. ej. tras dividir)
            this.formas = [];                 // [{ id, tipo, receta, feature, anchoM, lote, color }]
            this.recetas = (opciones.recetas || []).map(r => ({ ...r, id: String(r.id) }));
            this.recetaActiva = this.recetas[0] ? this.recetas[0].id : null;
            this.haDeclaradas = {};           // 'loteId|recetaId' → ha escritas a mano
            // Fecha, máquina y chofer con que se pinta (cada área nueva los copia)
            this.trabajo = { fecha: null, maquina_id: null, maquina: '', propiedad: '', proveedor: '', chofer: '' };
            this.capas = new Map();           // id → L.Layer
            this.historial = [];
            this.rehacerPila = [];
            this.herramienta = 'navegar';
            // Partir lotes: líneas de corte (ayuda de dibujo, no se guardan con el descargo)
            this.cortes = [];                 // [{ feature: LineString, loteId: null | id del lote al que se limita }]
            this.partesIguales = 2;           // herramienta 'dividir': en cuántas partes
            this.anchoM = 15;
            this.iman = opciones.iman !== false;                     // pegar vértices al borde de los lotes
            this.limitarALotes = opciones.limitarALotes !== false;   // cortar lo dibujado en el límite del lote
            this._seq = 0;

            this.lotes = (opciones.lotes || []).map(l => ({
                ...l,
                feature: l.coords && l.coords.length >= 3
                    ? this.turf.polygon([[...l.coords.map(([la, ln]) => [ln, la]), [l.coords[0][1], l.coords[0][0]]]])
                    : null
            }));
            this._dibujarLotes();

            this.capaFormas = L.layerGroup().addTo(map);
            this.capaPiezas = L.layerGroup().addTo(map);   // pedazos de lote que se pueden pintar de un toque
            this.capaCortes = L.layerGroup().addTo(map);
            // Ayudas de Geoman ("toca para poner el primer vértice"…) en español
            if (map.pm && typeof map.pm.setLang === 'function') { try { map.pm.setLang('es'); } catch (_) { /* sin traducción */ } }
            if (!this.soloLectura) this._prepararEventos();
        }

        // ── Lotes de fondo ──────────────────────────────────────────────────
        _dibujarLotes() {
            this.capaLotes = L.layerGroup().addTo(this.map);
            const enfoque = [];
            this.lotes.forEach(l => {
                if (!l.coords || l.coords.length < 3) return;
                const capa = L.polygon(l.coords, {
                    color: l.deLaOrden ? '#0f766e' : '#94a3b8',
                    weight: l.deLaOrden ? 2 : 1,
                    dashArray: l.deLaOrden ? null : '3 3',
                    fillColor: '#ffffff', fillOpacity: l.deLaOrden ? 1 : 0.6,
                    pmIgnore: false, snapIgnore: false, interactive: true
                }).bindTooltip(l.nombre, { permanent: true, direction: 'center', className: 'pintado-lote-etiqueta' });
                capa.on('click', (e) => this._clickLote(l, e));
                capa.addTo(this.capaLotes);
                l.capa = capa;
                if (l.deLaOrden) enfoque.push(...l.coords);
            });
            const todos = this.lotes.flatMap(l => l.coords || []);
            const pts = enfoque.length ? enfoque : todos;
            if (pts.length) this.map.fitBounds(pts, { padding: [30, 30], maxZoom: 17 });
        }

        // ── Recetas ─────────────────────────────────────────────────────────
        receta(id) { return this.recetas.find(r => r.id === String(id)) || null; }

        /** Nueva receta; por defecto copia los productos y dosis de otra (se ajusta lo que cambia) */
        agregarReceta(copiarDe) {
            this._guardarHistorial();
            const base = copiarDe ? this.receta(copiarDe) : null;
            const usados = new Set(this.recetas.map(r => r.color));
            const color = PALETA.find(c => !usados.has(c)) || PALETA[this.recetas.length % PALETA.length];
            let n = this.recetas.length + 1;
            while (this.recetas.some(r => r.nombre === `Receta ${n}`)) n++;
            const nueva = {
                id: 'r' + Date.now().toString(36) + (++this._seq),
                nombre: `Receta ${n}`, color,
                caudal: base ? base.caudal : null,
                fecha: (base && base.fecha) || this.trabajo.fecha || null,
                productos: base ? base.productos.map(p => ({ ...p })) : []
            };
            this.recetas.push(nueva);
            this.recetaActiva = nueva.id;
            this._emitir();
            return nueva;
        }

        /** Cambia nombre, color, caudal, fecha o productos/dosis de una receta */
        actualizarReceta(id, cambios) {
            const r = this.receta(id);
            if (!r) return;
            const cambiaColor = cambios.color && cambios.color !== r.color;
            const cambiaFecha = 'fecha' in cambios && (cambios.fecha || null) !== (r.fecha || null);
            if (cambiaFecha) this._guardarHistorial();
            Object.assign(r, cambios);
            if (cambiaFecha) {
                // La fecha es de la receta: sus áreas pasan a esa fecha (la usan la
                // cabecera del descargo y el informe) y se pinta con ella
                r.fecha = cambios.fecha || null;
                this.formas.forEach(f => {
                    if (String(f.receta) === r.id) f.trabajo = { ...(f.trabajo || {}), fecha: r.fecha };
                });
                if (this.recetaActiva === r.id) this.trabajo.fecha = r.fecha;
                this._redibujar();
            }
            if (cambiaColor) { this._redibujar(); if (this.recetaActiva === r.id && this.herramienta !== 'navegar') this.setHerramienta(this.herramienta); }
            this._emitir(!cambios.productos && !cambiaFecha);
        }

        /** Quita una receta con todo lo pintado con ella (siempre queda al menos una) */
        eliminarReceta(id) {
            if (this.recetas.length <= 1) return this.onAviso('Debe quedar al menos una receta');
            const rid = String(id);
            this._guardarHistorial();
            this.recetas = this.recetas.filter(r => r.id !== rid);
            this.formas = this.formas.filter(f => String(f.receta) !== rid);
            Object.keys(this.haDeclaradas).forEach(k => { if (k.endsWith('|' + rid)) delete this.haDeclaradas[k]; });
            if (this.recetaActiva === rid) this.recetaActiva = this.recetas[0].id;
            this._redibujar(); this._emitir();
        }

        setRecetaActiva(id) {
            const r = this.receta(id);
            if (!r) return;
            this.recetaActiva = String(id);
            // Cada receta recuerda con qué máquina y chofer se pintó la última vez
            // (igual que ya pasaba con la fecha): si se alterna entre recetas con
            // distinta maquinaria, cada una vuelve a la suya en vez de arrastrar
            // la de la receta anterior. Si esta receta nunca tuvo una, se deja lo
            // que ya había elegido arriba del mapa.
            if (r.fecha) this.trabajo.fecha = r.fecha;
            if (r.maquina_id || r.maquina) {
                this.trabajo = { ...this.trabajo, maquina_id: r.maquina_id ?? null, maquina: r.maquina || '', propiedad: r.propiedad || '', proveedor: r.proveedor || '' };
            }
            if (r.chofer) this.trabajo.chofer = r.chofer;
            if (this.herramienta !== 'navegar') this.setHerramienta(this.herramienta);
        }

        /** Hectáreas reales de una receta en un lote (null = volver a lo dibujado) */
        setHaDeclarada(loteId, recetaId, ha) {
            const k = claveHa(loteId, recetaId);
            const v = parseFloat(ha);
            if (ha === null || ha === '' || isNaN(v)) delete this.haDeclaradas[k];
            else this.haDeclaradas[k] = Math.max(0, v);
            this._emitir(true);
        }

        // ── Trabajo: fecha, máquina y chofer ────────────────────────────────
        setTrabajo(cambios) {
            this.trabajo = { ...this.trabajo, ...cambios };
            // Se guarda en la receta activa para poder recordarlo (ver setRecetaActiva)
            const r = this.receta(this.recetaActiva);
            if (r) Object.assign(r, cambios);
        }

        _trabajoActual() {
            const t = this.trabajo;
            return t.fecha || t.maquina || t.chofer ? { ...t } : null;
        }

        /** Corrige un área: le pone la fecha, máquina y chofer actuales */
        aplicarTrabajoAForma(id) {
            const forma = this.formas.find(f => f.id === id);
            const t = this._trabajoActual();
            if (!forma || !t) return this.onAviso('Primero elige fecha, máquina y chofer arriba del mapa');
            this._guardarHistorial();
            forma.trabajo = t;
            this._redibujar();
            this._emitir();
        }

        _htmlTrabajo(forma) {
            const t = forma.trabajo || {};
            const fecha = t.fecha ? t.fecha.split('-').reverse().join('/') : '';
            const filas = [
                fecha && `<div class="ap-popup-fila"><span>Fecha</span><b>${this._esc(fecha)}</b></div>`,
                t.maquina && `<div class="ap-popup-fila"><span>Máquina</span><b>${this._esc(t.maquina)}</b></div>`,
                t.propiedad === 'ALQUILADO' && `<div class="ap-popup-fila"><span>Alquilada</span><b>${this._esc(t.proveedor || 'sí')}</b></div>`,
                t.chofer && `<div class="ap-popup-fila"><span>Chofer</span><b>${this._esc(t.chofer)}</b></div>`
            ].filter(Boolean).join('');
            return filas || '<div class="ap-popup-tipo">Sin fecha, máquina ni chofer</div>';
        }

        // ── Herramientas ────────────────────────────────────────────────────
        setAnchoFranja(m) { this.anchoM = Math.max(0.5, parseFloat(m) || 15); }

        setHerramienta(nombre) {
            if (this.soloLectura) return;
            this._salirHerramienta();
            this.herramienta = nombre;
            const pm = this.map.pm;
            const estilo = { color: this._colorActual(), fillColor: this._colorActual(), fillOpacity: 0.35, weight: 2 };
            if (nombre === 'poligono' || nombre === 'recortar') {
                pm.enableDraw('Polygon', {
                    snappable: this.iman, snapDistance: 22, finishOn: 'dblclick', allowSelfIntersection: false,
                    templineStyle: { color: nombre === 'recortar' ? '#dc2626' : estilo.color, dashArray: '6 4' },
                    hintlineStyle: { color: nombre === 'recortar' ? '#dc2626' : estilo.color, dashArray: '6 4' },
                    pathOptions: nombre === 'recortar' ? { color: '#dc2626', fillOpacity: 0.1 } : estilo
                });
            } else if (nombre === 'rectangulo') {
                pm.enableDraw('Rectangle', { pathOptions: estilo, snappable: this.iman, snapDistance: 22 });
            } else if (nombre === 'editar') {
                this.capas.forEach((capa) => {
                    capa.eachLayer ? capa.eachLayer(c => c.pm && c.pm.enable({ allowSelfIntersection: false }))
                                   : capa.pm && capa.pm.enable();
                });
            } else if (nombre === 'pincel') {
                this.map.dragging.disable();
            } else if (nombre === 'partir') {
                // Línea de corte: se toca punto por punto y se termina con doble toque
                pm.enableDraw('Line', {
                    snappable: this.iman, snapDistance: 22, finishOn: 'dblclick',
                    templineStyle: { color: '#ea580c', dashArray: '8 6', weight: 3 },
                    hintlineStyle: { color: '#ea580c', dashArray: '8 6', weight: 3 },
                    pathOptions: { color: '#ea580c', weight: 3 }
                });
            }
            this.map.getContainer().classList.toggle('ap-cursor-cruz', ['poligono', 'rectangulo', 'recortar', 'pincel', 'lote', 'borrar', 'partir', 'pedazo', 'dividir'].includes(nombre));
            // Mientras se dibuja, lo ya pintado deja pasar el toque (para poder
            // dibujar encima o marcar un lote completo que ya tiene algo pintado)
            this.map.getContainer().classList.toggle('ap-formas-pasivas', ['poligono', 'rectangulo', 'recortar', 'pincel', 'lote', 'partir', 'pedazo', 'dividir'].includes(nombre));
            if (MODOS_PIEZAS.includes(nombre)) this._mostrarPiezas();
        }

        _salirHerramienta() {
            const pm = this.map.pm;
            if (pm.globalDrawModeEnabled && pm.globalDrawModeEnabled()) pm.disableDraw();
            if (this.herramienta === 'editar') {
                this.capas.forEach(capa => capa.eachLayer && capa.eachLayer(c => c.pm && c.pm.disable()));
            }
            if (this.herramienta === 'pincel') this.map.dragging.enable();
            this._trazoPincel = null;
            this.capaPiezas.clearLayers();
        }

        _colorActual() {
            const r = this.receta(this.recetaActiva);
            return r ? r.color : PALETA[0];
        }

        // ── Eventos de dibujo ───────────────────────────────────────────────
        _prepararEventos() {
            this.map.on('pm:create', (e) => {
                const geo = e.layer.toGeoJSON();
                this.map.removeLayer(e.layer);
                if (this.herramienta === 'recortar') this._recortar(geo);
                else if (this.herramienta === 'partir') this._agregarCorte(geo);
                else this._agregarForma(this.herramienta === 'rectangulo' ? 'rectangulo' : 'poligono', geo);
                // Sigue en la misma herramienta para dibujar la siguiente
                setTimeout(() => this.setHerramienta(this.herramienta), 0);
            });

            // Pincel: la pasada se convierte en una franja del ancho del equipo
            const el = this.map.getContainer();
            el.addEventListener('pointerdown', (ev) => {
                if (this.herramienta !== 'pincel' || ev.button > 0) return;
                ev.preventDefault();
                this._trazoPincel = [this.map.mouseEventToLatLng(ev)];
                this._lineaPincel = L.polyline(this._trazoPincel, {
                    color: this._colorActual(), opacity: 0.55, weight: this._pixelesDeFranja(), lineCap: 'round', lineJoin: 'round', pmIgnore: true
                }).addTo(this.map);
            });
            el.addEventListener('pointermove', (ev) => {
                if (!this._trazoPincel) return;
                this._trazoPincel.push(this.map.mouseEventToLatLng(ev));
                this._lineaPincel.setLatLngs(this._trazoPincel);
            });
            const fin = () => {
                if (!this._trazoPincel) return;
                const pts = this._trazoPincel;
                this._trazoPincel = null;
                this.map.removeLayer(this._lineaPincel);
                if (pts.length < 2) return;
                const linea = this.turf.lineString(pts.map(p => [p.lng, p.lat]));
                const franja = this.turf.buffer(linea, this.anchoM / 2, { units: 'meters' });
                this._agregarForma('franja', franja, { anchoM: this.anchoM });
            };
            window.addEventListener('pointerup', fin);
            window.addEventListener('pointercancel', fin);
        }

        _pixelesDeFranja() {
            const c = this.map.getCenter();
            const p1 = this.map.latLngToContainerPoint(c);
            const p2 = this.map.latLngToContainerPoint(L.latLng(c.lat, c.lng + this.anchoM / (111320 * Math.cos(c.lat * Math.PI / 180))));
            return Math.max(4, Math.abs(p2.x - p1.x));
        }

        _clickLote(lote, e) {
            if (this.soloLectura || !lote.feature) return;
            if (this.herramienta === 'lote') {
                L.DomEvent.stopPropagation(e);
                // Aviso de seguridad (no bloquea): si este lote ya tiene algo pintado
                // con la misma receta, puede ser sin querer (ej. "Lote completo"
                // tocado dos veces) — el solape entre recetas distintas ya se avisa
                // aparte en el resumen.
                const caja = this.turf.bbox(lote.feature);
                const yaAplicada = this.formas.some(f =>
                    String(f.receta) === String(this.recetaActiva) &&
                    cajasSeTocan(this.turf.bbox(f.feature), caja) &&
                    intersectar(this.turf, f.feature, lote.feature)
                );
                this._agregarForma('lote', JSON.parse(JSON.stringify(lote.feature)), { lote: lote.nombre });
                if (yaAplicada) {
                    const r = this.receta(this.recetaActiva);
                    this.onAviso(`${lote.nombre} ya tenía ${r ? r.nombre : 'esta receta'} aplicada. Se agregó igual: si fue sin querer, borra el área repetida.`);
                }
            } else if (this.herramienta === 'pedazo' || this.herramienta === 'dividir') {
                // Los pedazos libres tapan al lote; si el toque llega al lote es que ahí ya está pintado
                L.DomEvent.stopPropagation(e);
                this.onAviso('Esa parte del lote ya está pintada');
            }
        }

        // ── Partir lotes en pedazos ──────────────────────────────────────────
        // Pedazos = lo que falta pintar del lote (lote − todo lo pintado), cortado
        // por las líneas de corte. El sobrante sale solo: es el pedazo que queda.

        /** Línea dibujada: parte los lotes que cruza */
        _agregarCorte(geo) {
            const linea = geo.type === 'Feature' ? geo : this.turf.feature(geo);
            if (!linea.geometry || linea.geometry.type !== 'LineString') return;
            const cruzados = this.lotes.filter(l => l.feature && this._cruza(linea, l.feature));
            if (!cruzados.length) return this.onAviso('La línea no cruza ningún lote');
            this.cortes.push({ feature: linea, loteId: null });
            this._dibujarCortes();
            this._mostrarPiezas();
            const n = cruzados.map(l => this._piezasDeLote(l).length).reduce((a, b) => a + b, 0);
            this.onAviso(`${cruzados.map(l => l.nombre).join(', ')}: ${n} pedazo(s) para pintar. Usa “Pedazo” y toca el que quieras`);
        }

        _cruza(linea, poligono) {
            try { return this.turf.booleanIntersects(linea, poligono); } catch (_) { return false; }
        }

        /** Parte un pedazo en N partes de igual superficie, a lo largo de su lado largo */
        dividirPieza(pieza, n) {
            const partes = Math.max(2, Math.min(8, parseInt(n, 10) || 2));
            const lineas = lineasPartesIguales(this.turf, pieza.feature, partes);
            if (!lineas.length) return this.onAviso('No se pudo dividir ese pedazo');
            lineas.forEach(l => this.cortes.push({ feature: l, loteId: pieza.loteId }));
            this._dibujarCortes();
            // Listo para tocar la parte que se pinta
            if (this.onHerramienta) this.onHerramienta('pedazo'); else this.setHerramienta('pedazo');
            this.onAviso(`Dividido en ${partes} partes de ${(pieza.ha / partes).toFixed(2)} ha. Toca la que quieras pintar`);
        }

        quitarCortes() {
            if (!this.cortes.length) return this.onAviso('No hay cortes');
            this.cortes = [];
            this._dibujarCortes();
            if (MODOS_PIEZAS.includes(this.herramienta)) this._mostrarPiezas();
        }

        _dibujarCortes() {
            this.capaCortes.clearLayers();
            this.cortes.forEach(c => {
                L.geoJSON(c.feature, { style: { color: '#ea580c', weight: 2, dashArray: '6 5', opacity: 0.9 }, interactive: false, pmIgnore: true })
                    .addTo(this.capaCortes);
            });
        }

        /** Pedazos sin pintar de un lote: [{ feature, ha, loteId, lote }] */
        _piezasDeLote(lote) {
            const t = this.turf;
            if (!lote.feature) return [];
            let resto = lote.feature;
            const caja = t.bbox(lote.feature);
            const pintado = unir(t, this.formas.filter(f => cajasSeTocan(caja, t.bbox(f.feature))).map(f => f.feature));
            if (pintado) {
                try { resto = t.difference(resto, pintado); } catch (_) { /* geometría rara: se usa el lote entero */ }
                if (!resto) return [];
            }
            for (const c of this.cortes) {
                if (c.loteId != null && String(c.loteId) !== String(lote.id)) continue;
                if (!this._cruza(c.feature, resto)) continue;
                // Se resta una franja finísima (5 cm) a lo largo de la línea: así el lote queda en pedazos
                try {
                    const tajo = t.buffer(c.feature, CORTE_M / 2, { units: 'meters' });
                    resto = t.difference(resto, tajo) || resto;
                } catch (_) { /* línea inválida: se ignora */ }
            }
            return t.flatten(resto).features
                .map(f => ({ feature: f, ha: haDe(t, f), loteId: lote.id, lote: lote.nombre }))
                .filter(p => p.ha >= PIEZA_MIN_HA)
                .sort((a, b) => b.ha - a.ha);
        }

        /** Lotes donde vale la pena mostrar pedazos: los de la orden, los cortados y los ya empezados */
        _lotesConPiezas() {
            const t = this.turf;
            return this.lotes.filter(l => l.feature && (
                l.deLaOrden ||
                this.cortes.some(c => (c.loteId != null ? String(c.loteId) === String(l.id) : this._cruza(c.feature, l.feature))) ||
                this.formas.some(f => cajasSeTocan(t.bbox(f.feature), t.bbox(l.feature)) && intersectar(t, f.feature, l.feature))
            ));
        }

        _mostrarPiezas() {
            this.capaPiezas.clearLayers();
            if (!MODOS_PIEZAS.includes(this.herramienta)) return;
            const color = this._colorActual();
            const piezas = this._lotesConPiezas().flatMap(l => this._piezasDeLote(l));
            piezas.forEach(p => {
                const base = { color: '#ea580c', weight: 2, dashArray: '5 4', fillColor: color, fillOpacity: 0.06 };
                const capa = L.geoJSON(p.feature, { style: () => base, pmIgnore: true });
                if (p.ha >= 0.05) {
                    capa.bindTooltip(`${p.ha.toFixed(2)} ha`, { permanent: true, direction: 'center', className: 'ap-pieza-etiqueta' });
                }
                capa.on('mouseover', () => capa.setStyle({ fillOpacity: 0.45, weight: 3, dashArray: null }));
                capa.on('mouseout', () => capa.setStyle(base));
                capa.on('click', (e) => {
                    L.DomEvent.stopPropagation(e);
                    if (this.herramienta === 'pedazo') {
                        this._agregarForma('pieza', JSON.parse(JSON.stringify(p.feature)), { lote: p.lote });
                    } else if (this.herramienta === 'dividir') {
                        this.dividirPieza(p, this.partesIguales);
                    }
                });
                capa.addTo(this.capaPiezas);
            });
        }

        // ── Formas ──────────────────────────────────────────────────────────
        _agregarForma(tipo, feature, extra = {}) {
            if (!this.recetaActiva) return this.onAviso('Primero crea una receta');
            let geom = feature.type === 'Feature' ? feature : this.turf.feature(feature);
            if (!geom.geometry || !['Polygon', 'MultiPolygon'].includes(geom.geometry.type)) return;

            // "Limitar al lote": lo que se pasa del borde se corta en el límite del lote
            if (this.limitarALotes && tipo !== 'lote' && this.lotes.some(l => l.feature)) {
                const recortada = this._ajustarALotes(geom);
                if (!recortada) {
                    this.onAviso('El área quedó fuera de los lotes: no se agregó');
                    return;
                }
                const antes = haDe(this.turf, geom), despues = haDe(this.turf, recortada);
                if (antes - despues > 0.005) this.onAviso(`Ajustado al borde del lote (−${(antes - despues).toFixed(2)} ha fuera)`);
                geom = recortada;
            }
            this._guardarHistorial();
            const forma = { id: 'f' + (++this._seq) + '-' + Date.now().toString(36), tipo, receta: this.recetaActiva, feature: geom, ...extra };
            const trabajo = this._trabajoActual();
            const fechaReceta = (this.receta(this.recetaActiva) || {}).fecha;
            if (trabajo || fechaReceta) forma.trabajo = { ...(trabajo || {}), ...(fechaReceta ? { fecha: fechaReceta } : {}) };
            else if (!this._avisoSinMaquina) {
                // Aviso una sola vez por sesión: si nadie eligió máquina/chofer, el
                // área (y el resumen por máquina del anexo) queda "sin indicar".
                this._avisoSinMaquina = true;
                this.onAviso('No elegiste máquina ni chofer arriba del mapa: esta área va a quedar como "Sin máquina indicada".');
            }
            this.formas.push(forma);
            this._dibujarForma(forma, true);
            this._emitir();
        }

        _recortar(corte) {
            const afectadas = [];
            this._guardarHistorial();
            this.formas = this.formas.flatMap(f => {
                let resto;
                try { resto = this.turf.difference(f.feature, corte); } catch (_) { resto = f.feature; }
                if (!resto) { afectadas.push(f); return []; }
                if (JSON.stringify(resto.geometry) !== JSON.stringify(f.feature.geometry)) afectadas.push(f);
                return [{ ...f, feature: resto }];
            });
            if (!afectadas.length) {
                this.historial.pop();
                this.onAviso('El recorte no tocó ninguna área pintada');
                return;
            }
            this._redibujar();
            this._emitir();
            this.onAviso(`Recortado: ${afectadas.length} área(s)`);
        }

        borrarForma(id) {
            this._guardarHistorial();
            this.formas = this.formas.filter(f => f.id !== id);
            this._redibujar();
            this._emitir();
        }

        /** Pasa un área a otra receta (se pintó con la mezcla equivocada) */
        cambiarRecetaDeForma(id, recetaId) {
            const forma = this.formas.find(f => f.id === id);
            if (!forma || String(forma.receta) === String(recetaId) || !this.receta(recetaId)) return;
            this._guardarHistorial();
            forma.receta = String(recetaId);
            const capa = this.capas.get(id);
            if (capa) capa.setStyle(this._estiloForma(forma));
            this._emitir();
        }

        /** Color de la receta — el que tiene el área si no se eligió otro */
        _colorDeReceta(forma) {
            const r = this.receta(forma.receta);
            return r ? r.color : '#64748b';
        }

        _estiloForma(forma) {
            const color = forma.color || this._colorDeReceta(forma);
            return { color, fillColor: color, fillOpacity: 0.38, weight: 2, className: 'ap-forma' };
        }

        /** Cambia el color de un área (null = volver al color de la receta) */
        cambiarColor(id, color) {
            const forma = this.formas.find(f => f.id === id);
            if (!forma || (forma.color || null) === (color || null)) return;
            this._guardarHistorial();
            if (color) forma.color = color; else delete forma.color;
            const capa = this.capas.get(id);
            if (capa) capa.setStyle(this._estiloForma(forma));
            this._emitir();
        }

        _htmlColores(forma) {
            const actual = forma.color || this._colorDeReceta(forma);
            return `
                <div class="ap-popup-colores" role="group" aria-label="Color del área">
                    ${PALETA.map(c => `<button type="button" class="ap-color ${c === actual ? 'elegido' : ''}" data-color="${c}" style="background:${c}" title="Pintar el área de este color" aria-label="Color ${c}"></button>`).join('')}
                </div>
                <button type="button" class="ap-color-reset" ${forma.color ? '' : 'hidden'}>Volver al color de la receta</button>`;
        }

        _nombreProducto(id) {
            return (this.productos.find(p => String(p.id) === String(id)) || {}).nombre || id;
        }

        _htmlReceta(forma) {
            const r = this.receta(forma.receta);
            if (!r) return '<strong>Sin receta</strong>';
            const prods = (r.productos || []).map(p =>
                `<div class="ap-popup-prod"><span>${this._esc(this._nombreProducto(p.id))}</span><b>${p.dosis != null && p.dosis !== '' ? this._esc(p.dosis) : '—'}/ha</b></div>`).join('');
            return `<strong><span class="pintado-dot" style="background:${r.color};vertical-align:middle"></span> ${this._esc(r.nombre)}</strong>
                ${r.caudal ? `<div class="ap-popup-tipo">Caudal ${this._esc(r.caudal)} L/ha</div>` : ''}
                ${prods ? `<div class="ap-popup-prods">${prods}</div>` : ''}`;
        }

        _dibujarForma(forma, abrirDesglose) {
            const capa = L.geoJSON(forma.feature, { style: () => this._estiloForma(forma) });
            const d = desgloseForma(this.turf, forma.feature, this.lotes);
            const otrasRecetas = this.recetas.length > 1 && !this.soloLectura;
            const html = `
                <div class="ap-popup">
                    <div class="ap-popup-receta">${this._htmlReceta(forma)}</div>
                    <div class="ap-popup-tipo">${{ poligono: 'Polígono', rectangulo: 'Rectángulo', franja: `Franja de ${forma.anchoM || ''} m`, lote: 'Lote completo', pieza: 'Pedazo de lote' }[forma.tipo] || 'Área'}</div>
                    ${d.filas.map(r => `<div class="ap-popup-fila"><span>${this._esc(r.nombre)}</span><b>${r.ha.toFixed(2)} ha</b></div>`).join('')}
                    ${d.fuera > 0.005 ? `<div class="ap-popup-fila ap-fuera"><span>Fuera de lotes</span><b>${d.fuera.toFixed(2)} ha</b></div>` : ''}
                    <div class="ap-popup-total"><span>Total dibujado</span><b>${(d.total - d.fuera).toFixed(2)} ha</b></div>
                    <div class="ap-popup-sub">Trabajo</div>
                    <div class="ap-popup-trabajo">${this._htmlTrabajo(forma)}</div>
                    ${this.soloLectura ? '' : `<button type="button" class="ap-popup-aplicar-trabajo"><i class="fas fa-tractor"></i> Poner fecha, máquina y chofer actuales</button>`}
                    ${otrasRecetas ? `<div class="ap-popup-sub">Receta</div><select class="ap-popup-cambiar-receta">${this.recetas.map(r => `<option value="${this._esc(r.id)}" ${r.id === String(forma.receta) ? 'selected' : ''}>${this._esc(r.nombre)}</option>`).join('')}</select>` : ''}
                    ${this.soloLectura ? '' : `<div class="ap-popup-sub">Color</div><div class="ap-popup-colores-cont"></div>`}
                    ${this.soloLectura ? '' : `<button type="button" class="ap-popup-borrar" data-id="${forma.id}"><i class="fas fa-trash-alt"></i> Borrar esta área</button>`}
                </div>`;
            capa.bindPopup(html, { maxWidth: 270 });
            capa.on('popupopen', (e) => {
                const el = e.popup.getElement();
                const btnTrabajo = el.querySelector('.ap-popup-aplicar-trabajo');
                if (btnTrabajo) btnTrabajo.onclick = () => { this.map.closePopup(); this.aplicarTrabajoAForma(forma.id); };
                const btn = el.querySelector('.ap-popup-borrar');
                if (btn) btn.onclick = () => { this.map.closePopup(); this.borrarForma(btn.dataset.id); };
                const sel = el.querySelector('.ap-popup-cambiar-receta');
                if (sel) {
                    L.DomEvent.disableClickPropagation(sel);
                    sel.onchange = () => { this.map.closePopup(); this.cambiarRecetaDeForma(forma.id, sel.value); this._redibujar(); };
                }
                // Paleta: se arma al abrir; al elegir solo se actualiza la marca (no se
                // reemplaza el botón tocado: Leaflet tomaría el clic como clic en el mapa
                // y cerraría la ventanita)
                const cont = el.querySelector('.ap-popup-colores-cont');
                if (!cont) return;
                cont.innerHTML = this._htmlColores(forma);
                const reset = cont.querySelector('.ap-color-reset');
                const marcar = () => {
                    const actual = forma.color || this._colorDeReceta(forma);
                    cont.querySelectorAll('.ap-color').forEach(b => b.classList.toggle('elegido', b.dataset.color === actual));
                    reset.hidden = !forma.color;
                };
                cont.querySelectorAll('.ap-color').forEach(b => {
                    b.onclick = () => { this.cambiarColor(forma.id, b.dataset.color === this._colorDeReceta(forma) ? null : b.dataset.color); marcar(); };
                });
                reset.onclick = () => { this.cambiarColor(forma.id, null); marcar(); };
            });
            capa.on('click', (e) => {
                if (this.herramienta === 'borrar') { L.DomEvent.stopPropagation(e); this.borrarForma(forma.id); }
            });
            capa.on('pm:edit', () => {
                const nueva = capa.toGeoJSON().features[0];
                if (!nueva) return;
                this._guardarHistorial();
                forma.feature = nueva;
                this._emitir();
            });
            capa.addTo(this.capaFormas);
            this.capas.set(forma.id, capa);
            if (abrirDesglose) {
                const centro = this.turf.pointOnFeature(forma.feature).geometry.coordinates;
                capa.openPopup(L.latLng(centro[1], centro[0]));
            }
        }

        _redibujar() {
            this.capaFormas.clearLayers();
            this.capas.clear();
            this.formas.forEach(f => this._dibujarForma(f, false));
            if (this.herramienta === 'editar') this.setHerramienta('editar');
        }

        // ── Historial (lo dibujado y las recetas; las ha escritas son campos de formulario) ──
        _foto() { return JSON.stringify({ formas: this.formas, recetas: this.recetas, activa: this.recetaActiva }); }
        _restaurar(foto) {
            const f = JSON.parse(foto);
            this.formas = f.formas; this.recetas = f.recetas;
            this.recetaActiva = this.receta(f.activa) ? f.activa : (this.recetas[0] || {}).id || null;
        }
        _guardarHistorial() {
            this.historial.push(this._foto());
            if (this.historial.length > 50) this.historial.shift();
            this.rehacerPila = [];
        }
        deshacer() {
            if (!this.historial.length) return this.onAviso('Nada que deshacer');
            this.rehacerPila.push(this._foto());
            this._restaurar(this.historial.pop());
            this._redibujar(); this._emitir();
        }
        rehacer() {
            if (!this.rehacerPila.length) return this.onAviso('Nada que rehacer');
            this.historial.push(this._foto());
            this._restaurar(this.rehacerPila.pop());
            this._redibujar(); this._emitir();
        }
        /** Borra lo pintado con una receta (la receta queda) */
        limpiarReceta(recetaId) {
            const rid = String(recetaId);
            if (!this.formas.some(f => String(f.receta) === rid)) return;
            this._guardarHistorial();
            this.formas = this.formas.filter(f => String(f.receta) !== rid);
            this._redibujar(); this._emitir();
        }

        setIman(activo) { this.iman = !!activo; if (['poligono', 'rectangulo', 'recortar', 'partir'].includes(this.herramienta)) this.setHerramienta(this.herramienta); }
        setLimitarALotes(activo) { this.limitarALotes = !!activo; }

        /** Intersección con los lotes que toca (null si cae entera afuera) */
        _ajustarALotes(feature) {
            const caja = this.turf.bbox(feature);
            const tocados = this.lotes.filter(l => l.feature && cajasSeTocan(caja, this.turf.bbox(l.feature)));
            const partes = tocados.map(l => intersectar(this.turf, feature, l.feature)).filter(Boolean);
            const union = unir(this.turf, partes);
            return union && haDe(this.turf, union) > 0.0001 ? union : null;
        }

        limpiarTodo() {
            if (!this.formas.length) return;
            this._guardarHistorial();
            this.formas = [];
            this._redibujar(); this._emitir();
        }
        puedeDeshacer() { return this.historial.length > 0; }
        puedeRehacer() { return this.rehacerPila.length > 0; }

        // ── Resultados ──────────────────────────────────────────────────────
        /** @param {boolean} reusarGeometria  true si solo cambiaron ha escritas o dosis (no lo dibujado) */
        resumen(reusarGeometria) {
            if (!reusarGeometria || !this._geo) this._geo = calcularResumen(this.turf, this.formas, this.lotes, this.recetas);
            const r = { ...this._geo };
            r.descargo = calcularDescargo(r, this.recetas, this.haDeclaradas);
            return r;
        }

        _emitir(reusarGeometria) {
            // Lo pintado cambió: los pedazos libres también
            if (!reusarGeometria && MODOS_PIEZAS.includes(this.herramienta)) this._mostrarPiezas();
            this.onCambio(this.resumen(reusarGeometria));
        }

        /** Todo el mapa para guardar en el descargo (las ha escritas de lotes sin dibujo se descartan) */
        exportar() {
            const vivos = new Set(this.resumen().porLote.flatMap(l => l.recetas.map(rid => claveHa(l.id, rid))));
            const haDeclaradas = {};
            Object.entries(this.haDeclaradas).forEach(([k, v]) => { if (vivos.has(k)) haDeclaradas[k] = v; });
            return {
                version: 3,
                recetas: this.recetas.map(r => ({
                    id: r.id, nombre: r.nombre, color: r.color, caudal: r.caudal ?? null, fecha: r.fecha || null,
                    // Máquina/chofer recordados por receta (setTrabajo/setRecetaActiva)
                    maquina_id: r.maquina_id ?? null, maquina: r.maquina || null, propiedad: r.propiedad || null, proveedor: r.proveedor || null, chofer: r.chofer || null,
                    productos: (r.productos || []).map(p => ({ id: String(p.id), dosis: p.dosis ?? null }))
                })),
                formas: this.formas.map(f => ({ id: f.id, tipo: f.tipo, receta: f.receta, anchoM: f.anchoM || null, lote: f.lote || null, color: f.color || null, trabajo: f.trabajo || null, feature: f.feature })),
                haDeclaradas
            };
        }

        /** Reabre un mapa guardado (v3) o formas del formato anterior */
        cargar(guardado) {
            const m = normalizarMapa(guardado, this.recetas);
            this.recetas = m.recetas.map(r => ({ ...r, id: String(r.id) }));
            if (!this.receta(this.recetaActiva)) this.recetaActiva = this.recetas[0] ? this.recetas[0].id : null;
            this.formas = m.formas;
            this.haDeclaradas = { ...m.haDeclaradas };
            this._redibujar();
            this._emitir();
            const todas = this.formas.map(f => f.feature);
            if (todas.length) {
                const b = this.turf.bbox(this.turf.featureCollection(todas));
                this.map.fitBounds([[b[1], b[0]], [b[3], b[2]]], { padding: [30, 30], maxZoom: 17 });
            }
        }

        destruir() {
            this._salirHerramienta();
            this.map.off('pm:create');
            this.capaFormas.remove();
            this.capaPiezas.remove();
            this.capaCortes.remove();
            this.capaLotes.remove();
        }

        _esc(t) { return String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
    }

    MapaAplicacion.TANQUE = TANQUE;
    MapaAplicacion.PALETA = PALETA;
    MapaAplicacion.calcularResumen = calcularResumen;
    MapaAplicacion.calcularDescargo = calcularDescargo;
    MapaAplicacion.desgloseForma = desgloseForma;
    MapaAplicacion.normalizarMapa = normalizarMapa;
    MapaAplicacion.informeMapa = informeMapa;
    MapaAplicacion.claveMaquina = claveMaquina;
    MapaAplicacion.lineasPartesIguales = lineasPartesIguales;

    if (typeof module !== 'undefined' && module.exports) module.exports = { calcularResumen, calcularDescargo, desgloseForma, normalizarMapa, informeMapa, claveMaquina, lineasPartesIguales, TANQUE, PALETA };
    if (global) global.MapaAplicacion = MapaAplicacion;

})(typeof window !== 'undefined' ? window : globalThis);
