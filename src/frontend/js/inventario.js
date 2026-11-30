/**
 * Lógica de UI para Inventario - ERP LaSierra360
 * Incluye registro físico de stock y valorización contable de lotes.
 */

window.InventarioModule = {
    /**
     * Inicializa el formulario de nuevo producto
     */
    initNuevoProducto: async function() {
        const form = document.getElementById('form-nuevo-producto');
        if (!form) return;

        console.log('Inicializando formulario de nuevo producto...');

        // Cargar Categorías desde la Base de Datos
        const catSelect = document.getElementById('prod-categoria');
        try {
            const res = await fetch('/api/inventario/categorias');
            const result = await res.json();
            if (result.success && catSelect) {
                catSelect.innerHTML = '<option value="">Seleccionar...</option>' + 
                    result.data.map(c => `<option value="${c.id}">${c.nombre.charAt(0).toUpperCase() + c.nombre.slice(1)}</option>`).join('');
            }
        } catch (e) {
            console.error('Error cargando categorías:', e);
        }

        // Cargar Unidades desde la Base de Datos
        const unitSelect = document.getElementById('prod-unidad');
        try {
            const res = await fetch('/api/inventario/unidades');
            const result = await res.json();
            if (result.success && unitSelect) {
                unitSelect.innerHTML = '<option value="">Seleccionar...</option>' +
                    result.data.map(u => `<option value="${u.id}">${u.nombre} (${u.codigo})</option>`).join('');
            }
        } catch (e) {
            console.error('Error cargando unidades:', e);
        }

        // Cargar Casas Comerciales desde su catálogo (con opción de agregar una nueva)
        const casaSelect = document.getElementById('prod-casa-comercial-select');
        const casaNuevaInput = document.getElementById('prod-casa-comercial-nueva');
        const casaHidden = document.getElementById('prod-casa-comercial');
        try {
            const res = await fetch('/api/casas-comerciales?activo=true');
            const result = await res.json();
            if (casaSelect) {
                const casas = result.success ? result.data : [];
                casaSelect.innerHTML = '<option value="">Seleccionar...</option>' +
                    casas.map(c => `<option value="${c.nombre.replace(/"/g, '&quot;')}">${c.nombre}</option>`).join('') +
                    '<option value="__nueva__">+ Agregar nueva casa comercial...</option>';
            }
        } catch (e) {
            console.error('Error cargando casas comerciales:', e);
        }
        if (casaSelect && casaNuevaInput && casaHidden) {
            casaSelect.onchange = () => {
                if (casaSelect.value === '__nueva__') {
                    casaNuevaInput.style.display = '';
                    casaNuevaInput.value = '';
                    casaHidden.value = '';
                    casaNuevaInput.focus();
                } else {
                    casaNuevaInput.style.display = 'none';
                    casaHidden.value = casaSelect.value;
                }
            };
            casaNuevaInput.oninput = () => { casaHidden.value = casaNuevaInput.value.trim(); };
        }

        form.onsubmit = async (e) => {
            e.preventDefault();
            const btn = form.querySelector('button[type="submit"]');
            const btnOriginalContent = btn.innerHTML;

            if (!casaHidden.value.trim()) {
                alert('Elegí una casa comercial o escribí el nombre de una nueva.');
                return;
            }

            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';

            const formData = new FormData(form);
            const data = Object.fromEntries(formData.entries());

            // Convertir números
            data.stock_actual = parseFloat(data.stock_actual) || 0;
            data.stock_minimo = parseFloat(data.stock_minimo) || 0;

            try {
                const response = await fetch('/api/inventario/producto-individual', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });

                const result = await response.json();

                if (result.success) {
                    if (window.showToast) {
                        window.showToast('Producto creado exitosamente', 'success');
                    } else {
                        alert('Producto creado exitosamente');
                    }
                    if (typeof navigateTo === 'function') {
                        navigateTo('inventario-analisis');
                    }
                } else {
                    const msg = result.errores ? result.errores.join('\n') : (result.error || 'Error desconocido');
                    alert('Error al crear producto:\n' + msg);
                }
            } catch (error) {
                console.error('Error guardando producto:', error);
                alert('Error de conexión con el servidor');
            } finally {
                btn.disabled = false;
                btn.innerHTML = btnOriginalContent;
            }
        };
    },

    /**
     * Inicializa el formulario de carga de stock físico (lote) para productos existentes
     */
    initStockIngreso: function() {
        const form = document.getElementById('form-stock-ingreso');
        if (!form) return;

        console.log('Inicializando carga de lote físico...');

        const searchInput = document.getElementById('producto-search');
        const resultsDiv = document.getElementById('search-results');
        const idInput = document.getElementById('producto-id');
        const cantInput = document.getElementById('cantidad-unidades');
        const capInput = document.getElementById('capacidad-envase');
        const calcCard = document.getElementById('volumen-calculado-card');
        const totalDisp = document.getElementById('volumen-total-display');
        
        let searchTimeout = null;

        // Búsqueda en tiempo real
        searchInput.oninput = () => {
            clearTimeout(searchTimeout);
            const q = searchInput.value.trim();
            
            if (q.length < 3) {
                resultsDiv.style.display = 'none';
                return;
            }

            searchTimeout = setTimeout(async () => {
                try {
                    const response = await fetch(`/api/inventario/productos/buscar?q=${q}`);
                    const result = await response.json();
                    
                    if (result.success && result.data.length > 0) {
                        resultsDiv.innerHTML = result.data.map(p => `
                            <div class="search-result-item" data-id="${p.id}">
                                <span class="item-name">${p.nombre_comercial}</span>
                                <span class="item-details">${p.ingrediente_activo || ''} | Stock: ${p.stock_actual} ${p.unidad}</span>
                            </div>
                        `).join('');
                        resultsDiv.style.display = 'block';

                        // Event handlers para los items
                        resultsDiv.querySelectorAll('.search-result-item').forEach(item => {
                            item.onclick = () => {
                                const prodId = item.dataset.id;
                                const prod = result.data.find(x => x.id == prodId);
                                if (prod) this.seleccionarProducto(prod);
                            };
                        });
                    } else {
                        resultsDiv.innerHTML = '<div class="search-result-item">No se encontraron productos</div>';
                        resultsDiv.style.display = 'block';
                    }
                } catch (error) {
                    console.error('Error buscando productos:', error);
                }
            }, 300);
        };

        // Calculador en tiempo real del volumen total a registrar
        const actualizarCalculo = () => {
            const unidades = parseFloat(cantInput.value) || 0;
            const capacidad = parseFloat(capInput.value) || 0;
            const unidadMedida = document.getElementById('info-unidad')?.textContent || 'L / kg';

            if (unidades > 0 && capacidad > 0) {
                const total = (unidades * capacidad).toFixed(2);
                totalDisp.textContent = `${total} ${unidadMedida}`;
                calcCard.style.display = 'block';
            } else {
                calcCard.style.display = 'none';
            }
        };

        cantInput.oninput = actualizarCalculo;
        capInput.oninput = actualizarCalculo;
        
        // Cargar producto pendiente si viene redireccionado desde otra tabla
        const pendingId = localStorage.getItem('pending_stock_product_id');
        if (pendingId) {
            localStorage.removeItem('pending_stock_product_id');
            fetch(`/api/inventario/productos/${pendingId}`)
                .then(r => r.json())
                .then(res => {
                    if (res.success) this.seleccionarProducto(res.data);
                })
                .catch(err => console.error('Error cargando producto pendiente:', err));
        }

        // Cerrar resultados de búsqueda al hacer clic fuera
        document.addEventListener('click', (e) => {
            if (e.target !== searchInput && !resultsDiv.contains(e.target)) {
                resultsDiv.style.display = 'none';
            }
        });

        form.onsubmit = (e) => {
            e.preventDefault();
            const id = idInput.value;
            if (!id) {
                alert('Debe seleccionar un producto de la lista');
                return;
            }

            const unidades = parseFloat(cantInput.value);
            const capacidad = parseFloat(capInput.value);
            const fechaVenc = document.getElementById('fecha-vencimiento').value;
            const motivo = document.getElementById('motivo').value;
            const productoNombre = document.getElementById('info-nombre').textContent;
            const unidad = document.getElementById('info-unidad').textContent;
            const total = (unidades * capacidad).toFixed(2);

            const data = {
                cantidad_unidades: unidades,
                capacidad_envase: capacidad,
                fecha_vencimiento: fechaVenc,
                motivo: motivo,
                observaciones: document.getElementById('observaciones').value
            };

            const confirmMsg = `¿Está seguro de registrar el ingreso de <strong style="color:#1a472a">${unidades} envases de ${capacidad} ${unidad}</strong> (Total: ${total} ${unidad}) para el producto <strong>${productoNombre}</strong>?<br><br>Fecha Vencimiento: <strong>${fechaVenc}</strong><br>Motivo: <strong>${motivo}</strong>`;
            
            if (typeof window.showConfirmModal === 'function') {
                window.showConfirmModal({
                    title: 'Confirmar Ingreso de Lote',
                    message: confirmMsg,
                    confirmText: 'Sí, Registrar',
                    cancelText: 'No, Cancelar',
                    type: 'primary',
                    onConfirm: () => {
                        this.ejecutarIngresoStock(id, data);
                    }
                });
            } else {
                if (confirm(`¿Confirmar ingreso de ${unidades} envases de ${capacidad} ${unidad} (Total: ${total} ${unidad}) para ${productoNombre}?`)) {
                    this.ejecutarIngresoStock(id, data);
                }
            }
        };
    },

    /**
     * Petición AJAX para guardar el ingreso físico del lote
     */
    ejecutarIngresoStock: async function(id, data) {
        const btn = document.getElementById('btn-guardar-stock');
        const originalContent = btn ? btn.innerHTML : '';
        
        try {
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Procesando...';
            }

            const response = await fetch(`/api/inventario/productos/${id}/ingreso`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            const result = await response.json();
            if (result.success) {
                if (window.showToast) window.showToast('¡Ingreso registrado con éxito! Pendiente de valorizar.', 'success');
                
                if (typeof navigateTo === 'function') {
                    navigateTo('inventario-analisis');
                }
            } else {
                alert('Error: ' + (result.error || 'No se pudo registrar el ingreso'));
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = originalContent;
                }
            }
        } catch (error) {
            console.error('Error:', error);
            alert('Error de conexión con el servidor');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = originalContent;
            }
        }
    },

    /**
     * Llena el formulario con el producto seleccionado de la búsqueda
     */
    seleccionarProducto: function(p) {
        const searchInput = document.getElementById('producto-search');
        const resultsDiv = document.getElementById('search-results');
        const idInput = document.getElementById('producto-id');
        const infoCard = document.getElementById('producto-info-card');
        const labelUnidad = document.getElementById('label-unidad-capacidad');

        searchInput.value = p.nombre_comercial;
        idInput.value = p.id;
        resultsDiv.style.display = 'none';

        // Llenar info card
        document.getElementById('info-nombre').textContent = p.nombre_comercial;
        document.getElementById('info-categoria').textContent = p.categoria || 'Sin categoria';
        document.getElementById('info-stock').textContent = parseFloat(p.stock_actual).toFixed(2);
        document.getElementById('info-unidad').textContent = p.unidad;
        document.getElementById('info-ingrediente').textContent = p.ingrediente_activo || 'No especificado';
        
        if (labelUnidad) labelUnidad.textContent = p.unidad;
        if (infoCard) infoCard.style.display = 'block';

        // Disparar recálculo si había valores
        const cantInput = document.getElementById('cantidad-unidades');
        const capInput = document.getElementById('capacidad-envase');
        const calcCard = document.getElementById('volumen-calculado-card');
        const totalDisp = document.getElementById('volumen-total-display');
        const unidades = parseFloat(cantInput.value) || 0;
        const capacidad = parseFloat(capInput.value) || 0;
        if (unidades > 0 && capacidad > 0) {
            const total = (unidades * capacidad).toFixed(2);
            totalDisp.textContent = `${total} ${p.unidad}`;
            calcCard.style.display = 'block';
        }
    },

    /**
     * Inicializa la lógica de la pantalla de Valorizar Lotes (Contabilidad)
     */
    initValorizarLotes: async function() {
        console.log('Inicializando panel de valorización de lotes...');
        
        // 1. Cargar las monedas
        let monedas = [];
        try {
            const mRes = await fetch('/api/inventario/monedas');
            const mData = await mRes.json();
            if (mData.success) {
                monedas = mData.data;
            }
        } catch (e) {
            console.error('Error al cargar monedas:', e);
        }

        // Guardar monedas globalmente en el modulo para poder usarlas al renderizar
        this.monedasDisponibles = monedas;

        // 2. Cargar lotes pendientes
        this.cargarLotesPendientes();
    },

    /**
     * Obtiene los lotes pendientes de valorización desde la API y los renderiza en la tabla
     */
    cargarLotesPendientes: async function() {
        const tbody = document.getElementById('lotes-pendientes-body');
        if (!tbody) return;

        try {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align: center; padding: 30px; color: #64748b;">
                        <i class="fas fa-spinner fa-spin" style="font-size: 1.5rem; margin-bottom: 10px; display: block; color: #1e3a8a;"></i>
                        Cargando lotes pendientes...
                    </td>
                </tr>
            `;

            const response = await fetch('/api/inventario/lotes/pendientes');
            const result = await response.json();

            if (result.success && result.data.length > 0) {
                const monedas = this.monedasDisponibles || [];
                const optionsMonedas = monedas.map(m => `<option value="${m.id}">${m.codigo} (${m.simbolo})</option>`).join('');

                tbody.innerHTML = result.data.map(lote => {
                    const fechaIngreso = new Date(lote.fecha_ingreso).toLocaleDateString('es-EC', {
                        year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                    });
                    const fechaVenc = new Date(lote.fecha_vencimiento).toLocaleDateString('es-EC', {
                        year: 'numeric', month: 'short', day: 'numeric'
                    });
                    const volTotal = (parseFloat(lote.cantidad_unidades) * parseFloat(lote.capacidad_envase)).toFixed(2);

                    return `
                        <tr id="lote-row-${lote.id}">
                            <td>${fechaIngreso}</td>
                            <td>
                                <strong>${lote.producto_nombre}</strong><br>
                                <span style="font-size: 0.8rem; color: #64748b;">${lote.producto_codigo}</span>
                            </td>
                            <td>
                                <span class="badge-lote-info">
                                    ${parseFloat(lote.cantidad_unidades)} envases × ${parseFloat(lote.capacidad_envase)} ${lote.unidad_medida}
                                </span>
                            </td>
                            <td>
                                <span class="badge-volumen-total">
                                    ${volTotal} ${lote.unidad_medida}
                                </span>
                            </td>
                            <td>${fechaVenc}</td>
                            <td>${lote.ingresado_por_nombre || 'Sistema'}</td>
                            <td>
                                <div class="form-valorizar-inline">
                                    <input type="number" id="precio-lote-${lote.id}" placeholder="Precio / ${lote.unidad_medida}" step="0.01" min="0.01" required>
                                    <select id="moneda-lote-${lote.id}">
                                        ${optionsMonedas}
                                    </select>
                                    <button class="btn-save-cost" onclick="window.InventarioModule.guardarValoracion(${lote.id}, '${lote.unidad_medida}')" title="Guardar Costo">
                                        <i class="fas fa-check"></i>
                                    </button>
                                </div>
                            </td>
                        </tr>
                    `;
                }).join('');
            } else {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="7" style="text-align: center; padding: 40px; color: #64748b;">
                            <i class="fas fa-check-circle" style="font-size: 2rem; color: #16a34a; margin-bottom: 10px; display: block;"></i>
                            No hay lotes físicos pendientes de valorización contable.
                        </td>
                    </tr>
                `;
            }
        } catch (error) {
            console.error('Error al cargar lotes:', error);
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align: center; padding: 30px; color: #ef4444;">
                        <i class="fas fa-times-circle" style="font-size: 2rem; margin-bottom: 10px; display: block;"></i>
                        Error de conexión con el servidor al cargar lotes.
                    </td>
                </tr>
            `;
        }
    },

    /**
     * Envía la valorización del lote al servidor
     */
    guardarValoracion: async function(loteId, unidadMedida) {
        const precioInput = document.getElementById(`precio-lote-${loteId}`);
        const monedaSelect = document.getElementById(`moneda-lote-${loteId}`);
        const btn = document.querySelector(`#lote-row-${loteId} .btn-save-cost`);

        if (!precioInput || !monedaSelect) return;

        const precio = parseFloat(precioInput.value);
        const monedaId = monedaSelect.value;

        if (isNaN(precio) || precio <= 0) {
            alert('Debe ingresar un precio válido y mayor a 0');
            return;
        }

        try {
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            }

            const response = await fetch(`/api/inventario/lotes/${loteId}/valorizar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ precio, monedaId })
            });

            const result = await response.json();
            if (result.success) {
                if (window.showToast) {
                    window.showToast('Lote valorizado con éxito', 'success');
                } else {
                    alert('Lote valorizado con éxito');
                }
                // Remover la fila de la tabla
                const row = document.getElementById(`lote-row-${loteId}`);
                if (row) row.remove();
                
                // Si ya no quedan filas, refrescar la lista para pintar el mensaje de vacío
                const tbody = document.getElementById('lotes-pendientes-body');
                if (tbody && tbody.children.length === 0) {
                    this.cargarLotesPendientes();
                }
            } else {
                alert('Error: ' + (result.error || 'No se pudo valorizar el lote'));
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fas fa-check"></i>';
                }
            }
        } catch (error) {
            console.error('Error al guardar valoracion:', error);
            alert('Error de conexión con el servidor');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-check"></i>';
            }
        }
    }
};

// Mantener compatibilidad si algo aún llama a estas funciones directamente
window.loadInventarioProductoNuevo = async function(container) {
    if (typeof navigateTo === 'function') {
        navigateTo('inventario-producto-nuevo');
    }
};
