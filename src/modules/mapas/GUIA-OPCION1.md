# Guía Completa: Mapa Interactivo con Leaflet - Opción 1

## Índice
1. [Estructura Inicial](#1-estructura-inicial)
2. [Ejecutar el Proyecto](#2-ejecutar-el-proyecto)
3. [Agregar Marcadores](#3-agregar-marcadores)
4. [Agregar Áreas Clickeables](#4-agregar-áreas-clickeables)
5. [Panel de Información](#5-panel-de-información)
6. [Filtros y Leyenda](#6-filtros-y-leyenda)
7. [Búsqueda de Lotes](#7-búsqueda-de-lotes)
8. [Datos Dinámicos](#8-datos-dinámicos)
9. [Exportar/Guardar Estado](#9-exportarguardar-estado)
10. [Tips y Mejores Prácticas](#10-tips-y-mejores-prácticas)

---

## 1. Estructura Inicial

Tu carpeta debe tener esta estructura:

```
mapas/
├── RIO VERDE BLOQUE A (1).svg    # Tu archivo SVG
├── opcion1-simple.html            # Archivo base
├── css/
│   └── styles.css                 # Estilos personalizados
├── js/
│   └── app.js                     # Lógica JavaScript
└── data/
    └── lotes.json                 # Datos de los lotes
```

---

## 2. Ejecutar el Proyecto

### Opción A: Servidor Local con Python
```bash
# Python 3
cd d:\DESARROLLO_DE_SOFTWARE\orden_aplicacion\mapas
python -m http.server 8000

# Luego abre: http://localhost:8000/opcion1-simple.html
```

### Opción B: Servidor Local con Node.js
```bash
# Instalar http-server globalmente
npm install -g http-server

# Ejecutar
cd d:\DESARROLLO_DE_SOFTWARE\orden_aplicacion\mapas
http-server -p 8000

# Abrir: http://localhost:8000/opcion1-simple.html
```

### Opción C: Live Server en VS Code
1. Instala la extensión "Live Server"
2. Click derecho en `opcion1-simple.html`
3. Selecciona "Open with Live Server"

---

## 3. Agregar Marcadores

Puedes agregar marcadores sobre el SVG para identificar lotes específicos:

```javascript
// Agregar un marcador simple
var marker = L.marker([500, 400]).addTo(map);
marker.bindPopup("<b>Lote A-001</b><br>Disponible");

// Marcador con icono personalizado
var iconoDisponible = L.icon({
    iconUrl: 'img/marker-green.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34]
});

var marker2 = L.marker([300, 200], {icon: iconoDisponible}).addTo(map);

// Múltiples marcadores desde un array
var lotes = [
    {pos: [200, 150], nombre: "Lote A-001", estado: "disponible"},
    {pos: [250, 150], nombre: "Lote A-002", estado: "vendido"},
    {pos: [300, 150], nombre: "Lote A-003", estado: "reservado"}
];

lotes.forEach(function(lote) {
    L.marker(lote.pos)
        .bindPopup("<b>" + lote.nombre + "</b><br>Estado: " + lote.estado)
        .addTo(map);
});
```

---

## 4. Agregar Áreas Clickeables

Para hacer áreas rectangulares o poligonales clickeables sobre el mapa:

```javascript
// Rectángulo clickeable
var bounds = [[200, 100], [250, 160]]; // [[y1, x1], [y2, x2]]
var loteRect = L.rectangle(bounds, {
    color: "#4CAF50",
    weight: 2,
    fillOpacity: 0.3
}).addTo(map);

loteRect.bindPopup("<b>Lote A-001</b><br>200 m²<br>$45,000");

// Evento click personalizado
loteRect.on('click', function(e) {
    console.log('Lote clickeado:', e.latlng);
    // Aquí puedes abrir un modal, cargar datos, etc.
});

// Polígono para formas irregulares
var lotePoligono = L.polygon([
    [300, 200],
    [300, 280],
    [350, 290],
    [360, 210]
], {
    color: '#ff9800',
    fillOpacity: 0.4
}).addTo(map);

lotePoligono.bindPopup("<b>Lote B-005</b><br>Forma irregular");

// Efecto hover
loteRect.on('mouseover', function() {
    this.setStyle({ fillOpacity: 0.7 });
});

loteRect.on('mouseout', function() {
    this.setStyle({ fillOpacity: 0.3 });
});
```

### Crear múltiples áreas desde datos:

```javascript
var lotesData = [
    {
        id: "A-001",
        bounds: [[200, 100], [250, 160]],
        estado: "disponible",
        area: "200 m²",
        precio: "$45,000"
    },
    {
        id: "A-002",
        bounds: [[200, 160], [250, 220]],
        estado: "vendido",
        area: "180 m²",
        precio: "$42,000"
    },
    {
        id: "A-003",
        bounds: [[200, 220], [250, 280]],
        estado: "reservado",
        area: "190 m²",
        precio: "$44,000"
    }
];

function getColorByEstado(estado) {
    switch(estado) {
        case 'disponible': return '#4CAF50';
        case 'vendido': return '#f44336';
        case 'reservado': return '#ff9800';
        default: return '#9e9e9e';
    }
}

var lotesLayer = L.layerGroup().addTo(map);

lotesData.forEach(function(lote) {
    var rect = L.rectangle(lote.bounds, {
        color: getColorByEstado(lote.estado),
        weight: 2,
        fillOpacity: 0.4
    });

    rect.bindPopup(`
        <div style="min-width: 150px;">
            <h4 style="margin: 0 0 10px 0;">Lote ${lote.id}</h4>
            <p><strong>Estado:</strong> ${lote.estado}</p>
            <p><strong>Área:</strong> ${lote.area}</p>
            <p><strong>Precio:</strong> ${lote.precio}</p>
        </div>
    `);

    // Hover effects
    rect.on('mouseover', function() {
        this.setStyle({ fillOpacity: 0.7, weight: 3 });
    });

    rect.on('mouseout', function() {
        this.setStyle({ fillOpacity: 0.4, weight: 2 });
    });

    rect.addTo(lotesLayer);
});
```

---

## 5. Panel de Información

Agregar un panel lateral que muestre información del lote seleccionado:

```html
<!-- Agregar en el HTML -->
<div id="info-lote" class="panel-lote">
    <h3>Selecciona un lote</h3>
    <div id="lote-detalles">
        <p>Haz clic en un lote para ver sus detalles</p>
    </div>
</div>
```

```css
/* Estilos CSS */
.panel-lote {
    position: absolute;
    top: 10px;
    left: 10px;
    width: 280px;
    background: white;
    border-radius: 8px;
    box-shadow: 0 2px 15px rgba(0,0,0,0.2);
    z-index: 1000;
    padding: 20px;
}

.panel-lote h3 {
    margin: 0 0 15px 0;
    padding-bottom: 10px;
    border-bottom: 2px solid #3498db;
}

.lote-imagen {
    width: 100%;
    height: 120px;
    background: #f5f5f5;
    border-radius: 4px;
    margin-bottom: 15px;
}

.btn-cotizar {
    width: 100%;
    padding: 12px;
    background: #3498db;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 16px;
}

.btn-cotizar:hover {
    background: #2980b9;
}
```

```javascript
// JavaScript para actualizar el panel
function mostrarInfoLote(lote) {
    document.getElementById('lote-detalles').innerHTML = `
        <div class="lote-imagen"></div>
        <p><strong>ID:</strong> ${lote.id}</p>
        <p><strong>Manzana:</strong> ${lote.manzana || 'N/A'}</p>
        <p><strong>Estado:</strong>
            <span class="estado-${lote.estado}">${lote.estado.toUpperCase()}</span>
        </p>
        <p><strong>Área:</strong> ${lote.area}</p>
        <p><strong>Precio:</strong> <span style="font-size: 20px; color: #27ae60;">${lote.precio}</span></p>
        <button class="btn-cotizar" onclick="solicitarCotizacion('${lote.id}')">
            Solicitar Cotización
        </button>
    `;
}

function solicitarCotizacion(loteId) {
    alert('Solicitud de cotización para lote: ' + loteId);
    // Aquí puedes abrir un modal o redirigir a un formulario
}

// Modificar el evento click de los rectángulos
rect.on('click', function() {
    mostrarInfoLote(lote);
});
```

---

## 6. Filtros y Leyenda

```html
<!-- Panel de filtros -->
<div id="filtros" class="panel-filtros">
    <h4>Filtrar por estado:</h4>
    <label>
        <input type="checkbox" id="filtro-disponible" checked>
        <span class="color-box disponible"></span> Disponibles
    </label>
    <label>
        <input type="checkbox" id="filtro-reservado" checked>
        <span class="color-box reservado"></span> Reservados
    </label>
    <label>
        <input type="checkbox" id="filtro-vendido" checked>
        <span class="color-box vendido"></span> Vendidos
    </label>
</div>
```

```css
.panel-filtros {
    position: absolute;
    bottom: 30px;
    left: 10px;
    background: white;
    padding: 15px;
    border-radius: 8px;
    box-shadow: 0 2px 10px rgba(0,0,0,0.2);
    z-index: 1000;
}

.panel-filtros label {
    display: flex;
    align-items: center;
    margin: 8px 0;
    cursor: pointer;
}

.color-box {
    width: 16px;
    height: 16px;
    margin: 0 8px;
    border-radius: 3px;
}

.color-box.disponible { background: #4CAF50; }
.color-box.reservado { background: #ff9800; }
.color-box.vendido { background: #f44336; }
```

```javascript
// Guardar referencia a los lotes por estado
var lotesPorEstado = {
    disponible: [],
    reservado: [],
    vendido: []
};

// Al crear los rectángulos, guardarlos en el objeto
lotesData.forEach(function(lote) {
    var rect = L.rectangle(lote.bounds, {...});
    lotesPorEstado[lote.estado].push(rect);
    rect.addTo(map);
});

// Función para filtrar
function aplicarFiltros() {
    var mostrarDisponible = document.getElementById('filtro-disponible').checked;
    var mostrarReservado = document.getElementById('filtro-reservado').checked;
    var mostrarVendido = document.getElementById('filtro-vendido').checked;

    lotesPorEstado.disponible.forEach(function(lote) {
        if (mostrarDisponible) {
            map.addLayer(lote);
        } else {
            map.removeLayer(lote);
        }
    });

    lotesPorEstado.reservado.forEach(function(lote) {
        if (mostrarReservado) {
            map.addLayer(lote);
        } else {
            map.removeLayer(lote);
        }
    });

    lotesPorEstado.vendido.forEach(function(lote) {
        if (mostrarVendido) {
            map.addLayer(lote);
        } else {
            map.removeLayer(lote);
        }
    });
}

// Agregar eventos a los checkboxes
document.getElementById('filtro-disponible').addEventListener('change', aplicarFiltros);
document.getElementById('filtro-reservado').addEventListener('change', aplicarFiltros);
document.getElementById('filtro-vendido').addEventListener('change', aplicarFiltros);
```

---

## 7. Búsqueda de Lotes

```html
<div class="buscador">
    <input type="text" id="buscar-lote" placeholder="Buscar lote (ej: A-001)">
    <button onclick="buscarLote()">🔍</button>
</div>
```

```javascript
// Guardar referencia a lotes por ID
var lotesById = {};

lotesData.forEach(function(lote) {
    var rect = L.rectangle(lote.bounds, {...});
    lotesById[lote.id] = {
        layer: rect,
        data: lote
    };
    rect.addTo(map);
});

function buscarLote() {
    var busqueda = document.getElementById('buscar-lote').value.toUpperCase();

    if (lotesById[busqueda]) {
        var lote = lotesById[busqueda];

        // Hacer zoom al lote
        map.fitBounds(lote.layer.getBounds(), { padding: [50, 50] });

        // Abrir popup
        lote.layer.openPopup();

        // Resaltar temporalmente
        lote.layer.setStyle({ weight: 5, fillOpacity: 0.8 });
        setTimeout(function() {
            lote.layer.setStyle({ weight: 2, fillOpacity: 0.4 });
        }, 2000);

        // Mostrar en panel
        mostrarInfoLote(lote.data);
    } else {
        alert('Lote no encontrado');
    }
}

// Buscar al presionar Enter
document.getElementById('buscar-lote').addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        buscarLote();
    }
});
```

---

## 8. Datos Dinámicos

### Cargar datos desde un archivo JSON:

```javascript
// data/lotes.json
{
    "proyecto": "Rio Verde Bloque A",
    "actualizacion": "2024-01-15",
    "lotes": [
        {
            "id": "A-001",
            "manzana": "A",
            "bounds": [[200, 100], [250, 160]],
            "estado": "disponible",
            "area": "200 m²",
            "precio": 45000,
            "descripcion": "Lote esquinero con vista al parque"
        }
        // ... más lotes
    ]
}
```

```javascript
// Cargar datos
fetch('data/lotes.json')
    .then(response => response.json())
    .then(data => {
        console.log('Proyecto:', data.proyecto);
        console.log('Última actualización:', data.actualizacion);

        data.lotes.forEach(function(lote) {
            crearLote(lote);
        });
    })
    .catch(error => console.error('Error cargando datos:', error));

function crearLote(lote) {
    var rect = L.rectangle(lote.bounds, {
        color: getColorByEstado(lote.estado),
        weight: 2,
        fillOpacity: 0.4
    }).addTo(map);

    rect.bindPopup(generarPopupHTML(lote));

    // Guardar referencias
    lotesById[lote.id] = { layer: rect, data: lote };
    lotesPorEstado[lote.estado].push(rect);
}

function generarPopupHTML(lote) {
    return `
        <div class="lote-popup">
            <h4>Lote ${lote.id}</h4>
            <p><strong>Manzana:</strong> ${lote.manzana}</p>
            <p><strong>Área:</strong> ${lote.area}</p>
            <p><strong>Precio:</strong> $${lote.precio.toLocaleString()}</p>
            <p>${lote.descripcion}</p>
        </div>
    `;
}
```

---

## 9. Exportar/Guardar Estado

```javascript
// Guardar vista actual
function guardarVista() {
    var center = map.getCenter();
    var zoom = map.getZoom();

    localStorage.setItem('mapaVista', JSON.stringify({
        center: [center.lat, center.lng],
        zoom: zoom
    }));
}

// Restaurar vista
function restaurarVista() {
    var vista = localStorage.getItem('mapaVista');
    if (vista) {
        vista = JSON.parse(vista);
        map.setView(vista.center, vista.zoom);
    }
}

// Guardar automáticamente al mover
map.on('moveend', guardarVista);

// Restaurar al cargar
restaurarVista();

// Exportar lotes seleccionados
function exportarSeleccion() {
    var seleccionados = []; // Array con IDs de lotes seleccionados

    var dataStr = JSON.stringify(seleccionados, null, 2);
    var blob = new Blob([dataStr], { type: 'application/json' });
    var url = URL.createObjectURL(blob);

    var a = document.createElement('a');
    a.href = url;
    a.download = 'lotes-seleccionados.json';
    a.click();
}
```

---

## 10. Tips y Mejores Prácticas

### Rendimiento
- Para muchos lotes (>100), usa `L.layerGroup()` para agrupar
- Considera usar clustering si tienes muchos marcadores
- Carga datos de forma asíncrona

### Coordenadas del SVG
Para obtener las coordenadas exactas de los lotes en tu SVG:

1. **Método manual**: Abre el SVG en Inkscape o un editor de texto y busca los paths
2. **Método con herramientas**: Usa el navegador para inspeccionar elementos

```javascript
// Agregar esto temporalmente para obtener coordenadas
map.on('click', function(e) {
    console.log('Coordenadas:', e.latlng);
    // Copia estas coordenadas para definir tus lotes
});
```

### Responsividad
```javascript
// Ajustar mapa al redimensionar ventana
window.addEventListener('resize', function() {
    map.invalidateSize();
});
```

### Accesibilidad
```javascript
// Agregar títulos a los elementos
rect.getElement().setAttribute('title', 'Lote ' + lote.id);
rect.getElement().setAttribute('aria-label', 'Lote ' + lote.id + ', ' + lote.estado);
```

---

## Siguiente Paso Recomendado

1. Abre `opcion1-simple.html` en un servidor local
2. Usa el evento click para obtener las coordenadas de cada lote
3. Crea el archivo `data/lotes.json` con los datos reales
4. Implementa las áreas clickeables usando los bounds correctos

¿Necesitas ayuda con algún paso específico?
