/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PINTADO DE MAPA A MANO ALZADA — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Para el Descargo de Agroquímicos: en vez de escribir "Lote 1, Lote 2A" y un
 * número de hectáreas a ojo, el técnico/auxiliar PINTA con el dedo (o el mouse)
 * por dónde pasó fumigando, un producto a la vez. El trazo se dibuja difuminado
 * (como un aerógrafo), no como un polígono preciso.
 *
 * El área no se calcula "coloreando pixeles" — se calcula igual que un monitor
 * GPS de pulverización real: longitud del trazo recorrido × ancho de la franja
 * de trabajo del equipo (el ancho real del aspersor/boom). Por eso cada pincel
 * pide el "ancho de franja" antes de pintar.
 *
 * Los puntos se guardan en lat/lng (no en píxeles), así el trazo se redibuja
 * correcto sin importar el zoom o si se mueve el mapa.
 *
 * @version 1.0.0
 */

class PintadoMapa {
    /**
     * @param {L.Map} map - instancia de Leaflet ya inicializada
     */
    constructor(map) {
        this.map = map;
        this.trazos = [];        // [{ productoId, nombre, color, anchoM, puntos: [[lat,lng], ...] }]
        this.trazoActual = null;
        this.activo = false;
        this.productoActual = null;
        this.anchoM = 15;        // ancho de franja por defecto (m) — ajustable por producto
        this.onCambio = null;    // callback(resumenPorProducto)

        this.canvas = document.createElement('canvas');
        this.canvas.style.cssText = 'position:absolute;top:0;left:0;z-index:650;pointer-events:none;touch-action:none;';
        map.getContainer().appendChild(this.canvas);
        this.ctx = this.canvas.getContext('2d');

        this._resize();
        this._dibujando = false;

        map.on('move zoom resize', () => { this._resize(); this._render(); });

        const el = map.getContainer();
        el.addEventListener('pointerdown', (e) => this._onDown(e));
        el.addEventListener('pointermove', (e) => this._onMove(e));
        window.addEventListener('pointerup', () => this._onUp());
        window.addEventListener('pointercancel', () => this._onUp());
    }

    _resize() {
        const size = this.map.getSize();
        this.canvas.width = size.x;
        this.canvas.height = size.y;
    }

    /** Activa el modo pintar con un producto específico. producto = {id, nombre, color} */
    activarPincel(producto, anchoM) {
        this.activo = true;
        this.productoActual = producto;
        if (anchoM) this.anchoM = anchoM;
        this.canvas.style.pointerEvents = 'auto';
        this.map.dragging.disable();
        if (this.map.tap) this.map.tap.disable();
        this.map.doubleClickZoom.disable();
        this.map.getContainer().style.cursor = 'crosshair';
    }

    desactivarPincel() {
        this.activo = false;
        this.canvas.style.pointerEvents = 'none';
        this.map.dragging.enable();
        if (this.map.tap) this.map.tap.enable();
        this.map.doubleClickZoom.enable();
        this.map.getContainer().style.cursor = '';
    }

    _puntoDesdeEvento(e) {
        const rect = this.map.getContainer().getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const latlng = this.map.containerPointToLatLng([x, y]);
        return [latlng.lat, latlng.lng];
    }

    _onDown(e) {
        if (!this.activo) return;
        e.preventDefault();
        this.trazoActual = {
            productoId: this.productoActual.id,
            nombre: this.productoActual.nombre,
            color: this.productoActual.color || '#16a34a',
            anchoM: this.anchoM,
            puntos: [this._puntoDesdeEvento(e)],
        };
        this._dibujando = true;
    }

    _onMove(e) {
        if (!this.activo || !this._dibujando) return;
        const pt = this._puntoDesdeEvento(e);
        const puntos = this.trazoActual.puntos;
        const ultimo = puntos[puntos.length - 1];
        // Evita acumular puntos redundantes cuando el dedo casi no se mueve
        if (this.map.distance(ultimo, pt) > 0.3) {
            puntos.push(pt);
            this._render();
        }
    }

    _onUp() {
        if (!this._dibujando) return;
        this._dibujando = false;
        if (this.trazoActual && this.trazoActual.puntos.length > 1) {
            this.trazos.push(this.trazoActual);
        }
        this.trazoActual = null;
        this._render();
        if (this.onCambio) this.onCambio(this.resumenPorProducto());
    }

    /** Metros reales que representa 1 píxel en el punto dado, al zoom actual */
    _metrosPorPixel(latlngArr) {
        const zoom = this.map.getZoom();
        const p1 = this.map.project(latlngArr, zoom);
        const l2 = this.map.unproject([p1.x + 1, p1.y], zoom);
        return this.map.distance(latlngArr, l2);
    }

    _render() {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        const todos = this.trazoActual ? this.trazos.concat([this.trazoActual]) : this.trazos;
        todos.forEach((t) => this._dibujarTrazo(t));
    }

    _dibujarTrazo(trazo) {
        const ctx = this.ctx;
        const puntos = trazo.puntos;
        if (puntos.length < 2) return;

        const centro = puntos[Math.floor(puntos.length / 2)];
        const metrosPorPixel = this._metrosPorPixel(centro) || 1;
        const anchoPx = Math.max(4, trazo.anchoM / metrosPorPixel);

        const pantalla = puntos.map((p) => this.map.latLngToContainerPoint(p));

        ctx.save();
        ctx.filter = 'blur(' + (anchoPx * 0.25).toFixed(1) + 'px)';
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = trazo.color;
        ctx.lineWidth = anchoPx;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pantalla[0].x, pantalla[0].y);
        for (let i = 1; i < pantalla.length; i++) ctx.lineTo(pantalla[i].x, pantalla[i].y);
        ctx.stroke();
        ctx.restore();
    }

    /** Hectáreas de un trazo: largo recorrido (m) × ancho de franja (m) / 10000 */
    areaHaDeTrazo(trazo) {
        let largo = 0;
        for (let i = 1; i < trazo.puntos.length; i++) {
            largo += this.map.distance(trazo.puntos[i - 1], trazo.puntos[i]);
        }
        return (largo * trazo.anchoM) / 10000;
    }

    /** [{ productoId, nombre, areaHa, trazos }] — para llenar la tabla de productos */
    resumenPorProducto() {
        const mapa = {};
        this.trazos.forEach((t) => {
            if (!mapa[t.productoId]) mapa[t.productoId] = { productoId: t.productoId, nombre: t.nombre, areaHa: 0, trazos: [] };
            mapa[t.productoId].areaHa += this.areaHaDeTrazo(t);
            mapa[t.productoId].trazos.push(t);
        });
        return Object.values(mapa);
    }

    areaTotalHa() {
        return this.trazos.reduce((sum, t) => sum + this.areaHaDeTrazo(t), 0);
    }

    deshacerUltimo() {
        this.trazos.pop();
        this._render();
        if (this.onCambio) this.onCambio(this.resumenPorProducto());
    }

    limpiarProducto(productoId) {
        this.trazos = this.trazos.filter((t) => t.productoId !== productoId);
        this._render();
        if (this.onCambio) this.onCambio(this.resumenPorProducto());
    }

    limpiarTodo() {
        this.trazos = [];
        this._render();
        if (this.onCambio) this.onCambio([]);
    }

    /** Para guardar en el backend junto al descargo */
    exportarTrazos() {
        return this.trazos.map((t) => ({
            productoId: t.productoId,
            nombre: t.nombre,
            color: t.color,
            anchoM: t.anchoM,
            puntos: t.puntos,
            areaHa: Math.round(this.areaHaDeTrazo(t) * 100) / 100,
        }));
    }

    /** Para reabrir un descargo ya guardado (ej. Mayerly revisando) */
    cargarTrazos(data) {
        this.trazos = (data || []).map((t) => ({ ...t }));
        this._render();
        if (this.onCambio) this.onCambio(this.resumenPorProducto());
    }

    destruir() {
        this.desactivarPincel();
        this.canvas.remove();
    }
}

window.PintadoMapa = PintadoMapa;
