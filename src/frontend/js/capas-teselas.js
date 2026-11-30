/**
 * Helpers de paneles flotantes para pantallas con mapa Leaflet (Mapas y el boceto de
 * Planificación): el panel de capas de teselas de dron y el arrastre/minimizado de los
 * paneles flotantes (`.panel-herramientas`). Un solo lugar para no duplicar este comportamiento
 * entre mapas.js y produccion-plan-mapa.js.
 */

/**
 * Panel reutilizable para una categoría de teselas de dron (ortomosaico, mapa de ambientes, NDVI,
 * análisis de cultivo RGB): casilla "Activar todos los lotes", buscador y botón de centrar sin
 * activar la capa.
 *
 * `activo()` evita tocar un mapa que ya se desmontó: si el usuario cambió de pantalla mientras la
 * petición de teselas seguía en el aire, la respuesta tardía no debe agregar capas a un mapa viejo
 * ni pisar el `<div id="${id}-lista">` de la pantalla nueva. Por defecto siempre "activo".
 */
window.renderizarCapasTeselas = function(map, data, id, tema, activo = () => true) {
    const lista = document.getElementById(`${id}-lista`);
    try {
        if (lista) lista.replaceChildren();
        const seleccionables = [];
        const todos = lista ? document.createElement('input') : null;
        const sincronizarTodos = () => {
            if (!todos) return;
            const activas = seleccionables.filter(({ checkbox }) => checkbox.checked).length;
            todos.checked = seleccionables.length > 0 && activas === seleccionables.length;
            todos.indeterminate = activas > 0 && activas < seleccionables.length;
        };
        (data || []).forEach(capa => {
            const layer = L.tileLayer(capa.url, {
                minZoom: capa.minZoom || 10,
                maxZoom: Math.max(map.getMaxZoom(), capa.maxZoom || 21),
                maxNativeZoom: capa.maxZoom || 21,
                opacity: capa.opacidad != null ? capa.opacidad : 0.9,
                zIndex: capa.tema === 'ndvi' ? 230 : (capa.tema === 'mapa-de-ambientes' ? 220 : 210),
                bounds: capa.bounds ? [[capa.bounds.south, capa.bounds.west], [capa.bounds.north, capa.bounds.east]] : undefined,
            });
            if (capa.seleccionable) {
                if (!lista) return;
                const label = document.createElement('label');
                const fila = document.createElement('div');
                fila.className = 'mapas-ambiente-fila';
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.checked = capa.visiblePorDefecto === true;
                checkbox.addEventListener('change', () => {
                    if (!activo()) return;
                    if (checkbox.checked) layer.addTo(map);
                    else map.removeLayer(layer);
                    sincronizarTodos();
                });
                const titulo = document.createElement('span');
                titulo.textContent = capa.lote_origen || capa.lote || (capa.titulo || capa.nombre).replace(/\s*[—–-]?\s*Zoom\s+\d+\s*$/i, '');
                label.append(checkbox, titulo);
                const ver = document.createElement('button');
                ver.type = 'button';
                ver.className = 'mapas-ambiente-ver';
                ver.title = `Centrar en ${titulo.textContent}`;
                ver.setAttribute('aria-label', ver.title);
                const icono = document.createElement('i');
                icono.className = 'fas fa-eye';
                icono.setAttribute('aria-hidden', 'true');
                ver.append(icono);
                const b = capa.bounds;
                const ubicable = b && [b.south, b.west, b.north, b.east].every(Number.isFinite)
                    && b.south < b.north && b.west < b.east;
                ver.disabled = !ubicable;
                const centrar = () => {
                    if (!activo() || !ubicable) return;
                    map.fitBounds([[b.south, b.west], [b.north, b.east]], {
                        padding: [24, 24], maxZoom: map.getMaxZoom(), animate: false,
                    });
                };
                ver.addEventListener('click', (event) => {
                    event.stopPropagation();
                    centrar();
                });
                fila.append(label, ver);
                lista.append(fila);
                seleccionables.push({ checkbox, layer, fila, nombre: titulo.textContent, centrar });
                if (capa.visiblePorDefecto === true) layer.addTo(map);
            } else {
                layer.addTo(map);
            }
        });
        if (lista) {
            if (!seleccionables.length) {
                lista.textContent = `No hay ${tema} registrados.`;
            } else {
                const label = document.createElement('label');
                label.className = 'mapas-ambientes-todos';
                todos.type = 'checkbox';
                todos.id = `${id}-todos`;
                const titulo = document.createElement('span');
                titulo.textContent = 'Activar todos los lotes';
                todos.addEventListener('change', () => {
                    if (!activo()) return;
                    seleccionables.forEach(({ checkbox, layer }) => {
                        checkbox.checked = todos.checked;
                        if (todos.checked) layer.addTo(map);
                        else map.removeLayer(layer);
                    });
                    sincronizarTodos();
                });
                label.append(todos, titulo);
                const controles = document.createElement('div');
                controles.className = 'mapas-ambientes-controles';
                const buscar = document.createElement('input');
                buscar.type = 'search';
                buscar.placeholder = 'Buscar lote…';
                buscar.className = 'mapas-ambientes-buscar';
                buscar.setAttribute('aria-label', `Buscar lote en ${tema}`);
                const estado = document.createElement('p');
                estado.className = 'mapas-capas-nota';
                estado.setAttribute('role', 'status');
                estado.textContent = 'Pulsa el ojo para centrar sin activar la capa.';
                const normalizar = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
                const filtrar = () => {
                    const texto = normalizar(buscar.value);
                    const visibles = seleccionables.filter((item) => {
                        const coincide = normalizar(item.nombre).includes(texto);
                        item.fila.hidden = !coincide;
                        return coincide;
                    });
                    estado.textContent = visibles.length ? 'Pulsa el ojo para centrar sin activar la capa.' : 'No se encontraron lotes.';
                    return visibles;
                };
                buscar.addEventListener('input', filtrar);
                buscar.addEventListener('keydown', (event) => {
                    if (event.key !== 'Enter') return;
                    event.preventDefault();
                    const visibles = filtrar();
                    const exacto = visibles.find((item) => normalizar(item.nombre) === normalizar(buscar.value));
                    if (exacto || visibles.length === 1) (exacto || visibles[0]).centrar();
                    else if (visibles.length > 1) estado.textContent = 'Hay varios lotes. Pulsa el ojo del que deseas ver.';
                });
                controles.append(buscar, label, estado);
                lista.prepend(controles);
                sincronizarTodos();
            }
        }
    } catch (e) {
        if (lista && activo()) lista.textContent = `No se pudieron cargar los ${tema}. Vuelve a abrir el mapa para reintentar.`;
        console.warn('[Mapa] No se pudieron cargar las capas de teselas:', e.message);
    }
};

/**
 * Hace arrastrable (desde su `.panel-header`) y minimizable un panel flotante `.panel-herramientas`.
 * `opciones.alMinimizar(abierto)` se llama al minimizar/expandir (p. ej. para ajustar el panel en
 * móvil). `opciones.puedeArrastrar()` decide si el arrastre está permitido en ese momento (p. ej.
 * deshabilitarlo en pantallas chicas donde el panel usa un layout fijo).
 */
window.hacerPanelArrastrable = function(panel, btnMin, opciones = {}) {
    const { alMinimizar, puedeArrastrar } = opciones;
    const header = panel && panel.querySelector('.panel-header');
    if (!panel || !header) return;

    if (btnMin) {
        btnMin.addEventListener('click', () => {
            panel.classList.toggle('minimizado');
            if (alMinimizar) alMinimizar(!panel.classList.contains('minimizado'));
            const icon = btnMin.querySelector('i');
            if (panel.classList.contains('minimizado')) {
                icon.className = 'fas fa-chevron-right';
                btnMin.title = 'Expandir panel';
            } else {
                icon.className = 'fas fa-chevron-left';
                btnMin.title = 'Minimizar panel';
            }
        });
    }

    let dragging = false, startX, startY, startLeft, startTop;

    header.addEventListener('mousedown', (e) => {
        if (puedeArrastrar && !puedeArrastrar()) return;
        if (e.button !== 0 || e.target.closest('button')) return;
        dragging = true;
        panel.classList.add('arrastrando');
        const rect      = panel.getBoundingClientRect();
        const container = panel.parentElement.getBoundingClientRect();
        startX = e.clientX; startY = e.clientY;
        startLeft = rect.left - container.left;
        startTop  = rect.top  - container.top;
        e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const container = panel.parentElement.getBoundingClientRect();
        let newLeft = Math.max(0, Math.min(startLeft + (e.clientX - startX), container.width  - panel.offsetWidth));
        let newTop  = Math.max(0, Math.min(startTop  + (e.clientY - startY), container.height - panel.offsetHeight));
        panel.style.left = newLeft + 'px';
        panel.style.top  = newTop  + 'px';
    });

    document.addEventListener('mouseup', () => {
        if (!dragging) return;
        dragging = false;
        panel.classList.remove('arrastrando');
    });
};
