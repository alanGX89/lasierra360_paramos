# LotMapper - Documentación Técnica Completa

Sistema web para crear y gestionar mapas interactivos de lotes sobre planos SVG.

---

## Tabla de Contenidos

1. [Descripción General](#descripción-general)
2. [Arquitectura del Sistema](#arquitectura-del-sistema)
3. [Stack Tecnológico](#stack-tecnológico)
4. [Estructura del Proyecto](#estructura-del-proyecto)
5. [Base de Datos](#base-de-datos)
6. [API REST](#api-rest)
7. [Frontend - Páginas](#frontend---páginas)
8. [Sistema de Coordenadas](#sistema-de-coordenadas)
9. [Herramientas de Dibujo](#herramientas-de-dibujo)
10. [Instalación y Configuración](#instalación-y-configuración)
11. [Guía de Uso](#guía-de-uso)
12. [Migración de Datos](#migración-de-datos)

---

## Descripción General

LotMapper es una aplicación web que permite:

- **Crear múltiples proyectos/mapas** independientes
- **Superponer planos SVG** como base visual
- **Dibujar polígonos** que representan lotes sobre el plano
- **Visualizar mapas interactivos** con hover y popups informativos
- **Administrar lotes** desde un panel centralizado

### Casos de Uso

- Lotificaciones y fraccionamientos
- Cementerios (parcelas)
- Estacionamientos
- Planos arquitectónicos
- Cualquier plano que requiera zonificación interactiva

---

## Arquitectura del Sistema

```
┌─────────────────────────────────────────────────────────────┐
│                        CLIENTE                               │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐    │
│  │  index   │  │   mapa   │  │  editor  │  │  admin   │    │
│  │  .html   │  │  .html   │  │  .html   │  │  .html   │    │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘    │
│       │             │             │             │            │
│       └─────────────┴──────┬──────┴─────────────┘            │
│                            │                                 │
│                    ┌───────▼───────┐                        │
│                    │  Leaflet.js   │                        │
│                    │  + Canvas API │                        │
│                    └───────────────┘                        │
└────────────────────────────┬────────────────────────────────┘
                             │ HTTP/REST
┌────────────────────────────▼────────────────────────────────┐
│                       SERVIDOR                               │
│                  ┌─────────────────┐                        │
│                  │   Express.js    │                        │
│                  │   Puerto 3000   │                        │
│                  └────────┬────────┘                        │
│                           │                                  │
│                  ┌────────▼────────┐                        │
│                  │  better-sqlite3 │                        │
│                  └────────┬────────┘                        │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│                    BASE DE DATOS                             │
│                  ┌─────────────────┐                        │
│                  │   SQLite        │                        │
│                  │   lotes.db      │                        │
│                  └─────────────────┘                        │
└─────────────────────────────────────────────────────────────┘
```

---

## Stack Tecnológico

### Frontend

| Tecnología | Versión | Uso |
|------------|---------|-----|
| **HTML5** | - | Estructura de páginas |
| **CSS3** | - | Estilos y animaciones |
| **JavaScript ES6+** | - | Lógica del cliente |
| **Leaflet.js** | 1.9.4 | Mapas interactivos |
| **Canvas API** | - | Herramientas de dibujo |

### Backend

| Tecnología | Versión | Uso |
|------------|---------|-----|
| **Node.js** | 18+ | Runtime del servidor |
| **Express.js** | 4.18.2 | Framework web |
| **better-sqlite3** | 9.4.3 | Driver SQLite síncrono |
| **cors** | 2.8.5 | Manejo de CORS |

### Base de Datos

| Tecnología | Uso |
|------------|-----|
| **SQLite** | Almacenamiento persistente |

### ¿Por qué estas tecnologías?

- **Leaflet.js**: Librería de mapas ligera y flexible que soporta sistemas de coordenadas personalizados (CRS.Simple) ideales para planos no geográficos.
- **SQLite**: Base de datos embebida, sin necesidad de servidor de BD separado. Perfecta para aplicaciones de escritorio/local.
- **better-sqlite3**: Driver síncrono que simplifica el código y mejora rendimiento vs sqlite3 asíncrono.
- **Canvas API**: Permite dibujo vectorial en tiempo real con control total sobre los píxeles.

---

## Estructura del Proyecto

```
mapa-interactivo/
├── public/                    # Archivos estáticos (servidos por Express)
│   ├── index.html            # Selector de proyectos
│   ├── mapa.html             # Visor del mapa (solo lectura)
│   ├── editor.html           # Editor de lotes (dibujo)
│   ├── admin.html            # Panel de administración
│   └── img/                  # Carpeta para archivos SVG
│       └── *.svg             # Planos SVG de los proyectos
│
├── server/
│   ├── index.js              # Servidor Express + API REST
│   └── init-db.js            # Script para inicializar BD
│
├── database/
│   ├── schema.sql            # Esquema de tablas SQL
│   └── lotes.db              # Base de datos SQLite (generada)
│
├── package.json              # Dependencias y scripts
├── README.md                 # Documentación básica
└── DOCUMENTACION.md          # Esta documentación
```

---

## Base de Datos

### Diagrama Entidad-Relación

```
┌─────────────────────┐       ┌─────────────────────┐
│     PROYECTOS       │       │       LOTES         │
├─────────────────────┤       ├─────────────────────┤
│ id (PK)             │───┐   │ id (PK)             │
│ nombre              │   │   │ proyecto_id (FK)    │──┐
│ descripcion         │   └──▶│ nombre              │  │
│ archivo_svg         │       │ coordenadas (JSON)  │  │
│ ancho               │       │ color               │  │
│ alto                │       │ color_relleno       │  │
│ activo              │       │ opacidad            │  │
│ created_at          │       │ created_at          │  │
└─────────────────────┘       └─────────────────────┘  │
                                        │              │
                                        └──────────────┘
                                         ON DELETE CASCADE
```

### Tabla: `proyectos`

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `id` | INTEGER | Clave primaria autoincremental |
| `nombre` | VARCHAR(100) | Nombre del proyecto (requerido) |
| `descripcion` | TEXT | Descripción opcional |
| `archivo_svg` | VARCHAR(255) | Nombre del archivo SVG en `/img/` |
| `ancho` | INTEGER | Ancho del SVG en píxeles (default: 816) |
| `alto` | INTEGER | Alto del SVG en píxeles (default: 1056) |
| `activo` | BOOLEAN | Soft delete (1=activo, 0=eliminado) |
| `created_at` | DATETIME | Fecha de creación |

### Tabla: `lotes`

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `id` | INTEGER | Clave primaria autoincremental |
| `proyecto_id` | INTEGER | FK a proyectos.id |
| `nombre` | VARCHAR(50) | Nombre/identificador del lote |
| `coordenadas` | TEXT | Array JSON de puntos `[[x,y], [x,y], ...]` |
| `color` | VARCHAR(20) | Color del borde (default: #e94560) |
| `color_relleno` | VARCHAR(20) | Color de relleno (default: #2d4769) |
| `opacidad` | DECIMAL(3,2) | Opacidad del relleno 0-1 (default: 0.3) |
| `created_at` | DATETIME | Fecha de creación |

### Índices

```sql
CREATE INDEX idx_lotes_proyecto ON lotes(proyecto_id);
CREATE INDEX idx_lotes_nombre ON lotes(nombre);
CREATE INDEX idx_proyectos_activo ON proyectos(activo);
```

---

## API REST

Base URL: `http://localhost:3000/api`

### Archivos SVG

#### `GET /api/svg-disponibles`

Lista los archivos SVG disponibles en la carpeta `public/img/`.

**Respuesta:**
```json
[
  { "nombre": "plano1.svg", "ruta": "/img/plano1.svg" },
  { "nombre": "plano2.svg", "ruta": "/img/plano2.svg" }
]
```

---

### Proyectos

#### `GET /api/proyectos`

Lista todos los proyectos activos con conteo de lotes.

**Respuesta:**
```json
[
  {
    "id": 1,
    "nombre": "Rio Verde Bloque A",
    "descripcion": "Lotificación principal",
    "archivo_svg": "plano.svg",
    "ancho": 816,
    "alto": 1056,
    "activo": 1,
    "created_at": "2024-01-15 10:30:00",
    "total_lotes": 24
  }
]
```

#### `GET /api/proyectos/:id`

Obtiene un proyecto específico.

**Parámetros URL:**
- `id`: ID del proyecto

**Respuesta:** Objeto proyecto (sin `total_lotes`)

#### `POST /api/proyectos`

Crea un nuevo proyecto.

**Body (JSON):**
```json
{
  "nombre": "Nuevo Proyecto",
  "descripcion": "Descripción opcional",
  "archivo_svg": "mi-plano.svg",
  "ancho": 816,
  "alto": 1056
}
```

**Campos requeridos:** `nombre`, `archivo_svg`

**Respuesta:**
```json
{ "id": 5, "message": "Proyecto creado" }
```

#### `PUT /api/proyectos/:id`

Actualiza un proyecto existente.

**Body (JSON):** Campos opcionales a actualizar
```json
{
  "nombre": "Nombre actualizado",
  "descripcion": "Nueva descripción"
}
```

#### `DELETE /api/proyectos/:id`

Elimina un proyecto (soft delete - marca `activo = 0`).

---

### Lotes

#### `GET /api/proyectos/:proyectoId/lotes`

Lista todos los lotes de un proyecto.

**Respuesta:**
```json
[
  {
    "id": 1,
    "proyecto_id": 1,
    "nombre": "A-1",
    "coordenadas": [[100,200], [150,200], [150,250], [100,250]],
    "color": "#e94560",
    "color_relleno": "#2d4769",
    "opacidad": 0.3,
    "created_at": "2024-01-15 11:00:00"
  }
]
```

#### `GET /api/lotes/:id`

Obtiene un lote específico.

#### `POST /api/proyectos/:proyectoId/lotes`

Crea un lote en un proyecto.

**Body (JSON):**
```json
{
  "nombre": "B-5",
  "coordenadas": [[x1,y1], [x2,y2], [x3,y3], [x4,y4]],
  "color": "#e94560",
  "color_relleno": "#2d4769",
  "opacidad": 0.3
}
```

**Campos requeridos:** `nombre`, `coordenadas`

#### `PUT /api/lotes/:id`

Actualiza un lote.

#### `DELETE /api/lotes/:id`

Elimina un lote permanentemente.

---

## Frontend - Páginas

### 1. index.html - Selector de Proyectos

**URL:** `/` o `/index.html`

**Funcionalidad:**
- Muestra grid de tarjetas con todos los proyectos
- Preview del SVG de cada proyecto
- Conteo de lotes por proyecto
- Botón para crear nuevo proyecto (modal)
- Acciones: Ver mapa, Editar lotes, Eliminar

**Modal de Nuevo Proyecto:**
- Nombre (requerido)
- Descripción (opcional)
- Selector de archivos SVG (dropdown dinámico)
- Dimensiones: ancho y alto

### 2. mapa.html - Visor del Mapa

**URL:** `/mapa.html?id={proyectoId}`

**Funcionalidad:**
- Visualización del mapa con Leaflet
- SVG como capa base (ImageOverlay)
- Polígonos de lotes superpuestos
- Hover: resalta lote y muestra tooltip
- Click: muestra popup con información del lote
- Controles de zoom
- Solo lectura (no edición)

### 3. editor.html - Editor de Lotes

**URL:** `/editor.html?id={proyectoId}`

**Funcionalidad:**
- Sidebar con lista de lotes y herramientas
- Canvas de dibujo superpuesto al mapa
- 4 herramientas de dibujo
- Guardar/cancelar dibujo
- Editar nombre de lotes existentes
- Eliminar lotes
- Sincronización canvas-mapa en zoom/pan

### 4. admin.html - Panel de Administración

**URL:** `/admin.html`

**Funcionalidad:**
- Tabla con todos los lotes de todos los proyectos
- Filtro por proyecto (dropdown)
- Búsqueda por nombre de lote
- Edición inline de nombre, colores, opacidad
- Eliminar lotes
- Vista de coordenadas (JSON)

---

## Sistema de Coordenadas

### CRS.Simple de Leaflet

El sistema usa `L.CRS.Simple`, un sistema de coordenadas cartesiano simple donde:

- **Origen (0,0):** Esquina superior izquierda del SVG
- **Eje X:** Positivo hacia la derecha
- **Eje Y:** Positivo hacia abajo (invertido respecto a coordenadas geográficas)

```javascript
const map = L.map('map', {
    crs: L.CRS.Simple,
    minZoom: -2,
    maxZoom: 4
});

// Límites del mapa basados en dimensiones del SVG
const bounds = [[0, 0], [alto, ancho]];
```

### Conversión Canvas → LatLng

El editor usa un canvas HTML5 para dibujar. La conversión de coordenadas:

```javascript
function canvasALatLng(punto) {
    // Obtener posición relativa del canvas respecto al contenedor del mapa
    const mapRect = mapContainer.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();

    // Calcular offset
    const offsetX = canvasRect.left - mapRect.left;
    const offsetY = canvasRect.top - mapRect.top;

    // Convertir punto del canvas a punto del contenedor
    const containerPoint = L.point(punto.x + offsetX, punto.y + offsetY);

    // Convertir a coordenadas del mapa
    return map.containerPointToLatLng(containerPoint);
}
```

### Sincronización Canvas-Mapa

El canvas se reposiciona cuando el mapa se mueve o hace zoom:

```javascript
function ajustarCanvas() {
    const mapContainer = document.getElementById('map');
    const rect = mapContainer.getBoundingClientRect();

    canvas.width = rect.width;
    canvas.height = rect.height;
    canvas.style.left = rect.left + 'px';
    canvas.style.top = rect.top + 'px';
}

map.on('move', redibujarCanvas);
map.on('zoom', redibujarCanvas);
```

---

## Herramientas de Dibujo

### 1. Polígono (polygon)

Dibuja polígonos punto a punto.

- **Click:** Agrega un punto
- **Doble click:** Cierra el polígono
- **Resultado:** Array de puntos `[[x1,y1], [x2,y2], ...]`

### 2. Curva Bezier (curve)

Dibuja curvas suaves con puntos de control.

- **Click:** Agrega punto de ancla
- **Arrastre:** Define punto de control para la curva
- **Doble click:** Finaliza la curva
- **Resultado:** Curva interpolada como array de puntos

### 3. Mano Alzada (freehand)

Dibujo libre siguiendo el cursor.

- **Click + arrastre:** Dibuja siguiendo el movimiento
- **Soltar:** Finaliza el trazo
- **Resultado:** Array de puntos (simplificado)

### 4. Rectángulo (rectangle)

Dibuja rectángulos arrastrando.

- **Click + arrastre:** Define esquinas opuestas
- **Soltar:** Crea el rectángulo
- **Resultado:** 4 puntos `[[x1,y1], [x2,y1], [x2,y2], [x1,y2]]`

### Flujo de Dibujo

```
1. Seleccionar herramienta
2. Dibujar en el canvas
3. Click "Guardar" → Modal para nombre
4. Ingresar nombre del lote
5. Confirmar → POST a API
6. Lote aparece en lista y mapa
```

---

## Instalación y Configuración

### Requisitos

- Node.js 18 o superior
- npm (incluido con Node.js)

### Pasos de Instalación

```bash
# 1. Clonar o descargar el proyecto
cd mapa-interactivo

# 2. Instalar dependencias
npm install

# 3. Inicializar la base de datos
npm run init-db

# 4. Iniciar el servidor
npm start
```

### Scripts Disponibles

| Script | Comando | Descripción |
|--------|---------|-------------|
| `start` | `node server/index.js` | Inicia el servidor |
| `init-db` | `node server/init-db.js` | Crea/reinicia la BD |

### Variables de Configuración

En `server/index.js`:

```javascript
const PORT = 3000;  // Puerto del servidor
```

En la BD (defaults):

```javascript
ancho: 816   // Ancho default para nuevos proyectos
alto: 1056   // Alto default para nuevos proyectos
```

---

## Guía de Uso

### Crear un Nuevo Proyecto

1. Colocar el archivo SVG del plano en `public/img/`
2. Abrir `http://localhost:3000`
3. Click en tarjeta "+" (Nuevo Proyecto)
4. Llenar el formulario:
   - Nombre del proyecto
   - Seleccionar el archivo SVG del dropdown
   - Ajustar dimensiones si es necesario
5. Click "Crear Proyecto"
6. Se abrirá automáticamente el editor

### Dibujar Lotes

1. En el editor, seleccionar una herramienta del sidebar
2. Dibujar el lote sobre el plano
3. Click en "Guardar" (ícono de disco)
4. Ingresar nombre del lote (ej: "A-1", "B-5")
5. Confirmar
6. Repetir para cada lote

### Editar Lotes Existentes

1. En el editor, click en un lote de la lista
2. Se resalta en el mapa
3. Click en ícono de edición para cambiar nombre
4. Click en ícono de basura para eliminar

### Visualizar el Mapa

1. Desde la página principal, click en ícono de ojo
2. O acceder directamente: `/mapa.html?id={id}`
3. Hover sobre lotes para ver nombre
4. Click para ver popup con detalles

---

## Migración de Datos

### Opción 1: Importar JSON

Si tienes lotes en formato JSON:

```javascript
// Formato esperado
const lotes = [
    {
        nombre: "A-1",
        coordenadas: [[100,200], [150,200], [150,250], [100,250]]
    },
    // ...
];

// POST a la API
for (const lote of lotes) {
    await fetch(`/api/proyectos/${proyectoId}/lotes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(lote)
    });
}
```

### Opción 2: SVG con IDs

Si tu SVG ya tiene los lotes como elementos con IDs:

```xml
<svg>
    <polygon id="lote-A1" points="100,200 150,200 150,250 100,250"/>
    <polygon id="lote-A2" points="..."/>
</svg>
```

Se puede crear un script que extraiga los puntos de cada polygon.

### Opción 3: CSV/Excel

Formato CSV:
```csv
nombre,coordenadas
A-1,"[[100,200],[150,200],[150,250],[100,250]]"
A-2,"[[200,200],[250,200],[250,250],[200,250]]"
```

Script de importación:
```javascript
const csv = require('csv-parse');
// Leer CSV y hacer POST por cada fila
```

### Opción 4: GeoJSON

Si tienes datos en formato GeoJSON, convertir coordenadas:

```javascript
// GeoJSON usa [lng, lat], el sistema usa [y, x] invertido
const convertir = (geojson) => {
    return geojson.geometry.coordinates[0].map(([x, y]) => [y, x]);
};
```

---

## Consideraciones Técnicas

### Rendimiento

- SQLite es eficiente para hasta ~100,000 lotes
- Las coordenadas se guardan como JSON string
- Los índices optimizan búsquedas por proyecto y nombre

### Seguridad

- CORS habilitado (configurable)
- Sin autenticación (agregar si es necesario)
- Validación básica de inputs en API
- Soft delete para proyectos (recuperable)

### Limitaciones

- Single-user (sin control de concurrencia)
- Sin versionado de cambios
- Sin deshacer/rehacer en el editor
- SVGs deben colocarse manualmente en `/img/`

### Posibles Mejoras

- [ ] Autenticación de usuarios
- [ ] Historial de cambios
- [ ] Exportar a GeoJSON/KML
- [ ] Importador masivo de lotes
- [ ] Undo/Redo en editor
- [ ] Subida de SVG desde interfaz
- [ ] Capas adicionales sobre el mapa
- [ ] Búsqueda de lotes en visor
- [ ] Modo oscuro/claro

---

## Solución de Problemas

### Error: "La tabla proyectos no tiene columna X"

La base de datos tiene un esquema antiguo.

```bash
# Borrar la BD y reinicializar
rm database/lotes.db
npm run init-db
```

### El canvas se desfasa del mapa

Verificar que el CSS del canvas tenga:
```css
#draw-canvas {
    position: fixed;  /* No absolute */
}
```

### No aparecen archivos SVG en el dropdown

1. Verificar que los archivos estén en `public/img/`
2. Verificar que tengan extensión `.svg` (minúsculas)
3. Revisar consola del navegador para errores

### Los lotes no se guardan

1. Verificar que el servidor esté corriendo
2. Revisar consola del navegador (F12)
3. Verificar que la BD exista en `database/lotes.db`

---

## Licencia

Este proyecto es de uso libre para fines educativos y comerciales.

---

*Documentación generada para LotMapper v1.0*
