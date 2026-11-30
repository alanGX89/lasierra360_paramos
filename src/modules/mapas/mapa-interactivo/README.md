# LotMapper - Sistema de Mapeo de Lotes

Sistema web para crear y gestionar múltiples mapas de lotes sobre planos SVG.

## Características

- Soporte para múltiples proyectos/mapas
- Editor con herramientas de dibujo (polígonos, curvas, mano alzada, rectángulos)
- Visualización interactiva con hover y popups
- Panel de administración con filtros por proyecto
- Detección automática de archivos SVG en carpeta img/
- API RESTful

## Stack Tecnológico

- **Frontend:** HTML5, CSS3, JavaScript, Leaflet.js, Canvas API
- **Backend:** Node.js, Express.js
- **Base de datos:** SQLite (better-sqlite3)

## Estructura

```
mapa-interactivo/
├── public/
│   ├── index.html      # Selector de proyectos
│   ├── mapa.html       # Visor del mapa
│   ├── editor.html     # Editor de lotes
│   ├── admin.html      # Panel de administración
│   └── img/            # Archivos SVG
├── server/
│   ├── index.js        # API REST
│   └── init-db.js      # Inicializar BD
├── database/
│   └── schema.sql      # Esquema de tablas
└── package.json
```

## Instalación

```bash
cd mapa-interactivo
npm install
npm run init-db
npm start
```

## Uso

1. Colocar archivos SVG en la carpeta `public/img/`
2. Abrir http://localhost:3000/
3. Crear un nuevo proyecto seleccionando un archivo SVG
4. Usar el editor para dibujar los lotes
5. Ver el mapa o administrar desde el panel

## API Endpoints

### Proyectos

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/proyectos` | Listar proyectos |
| GET | `/api/proyectos/:id` | Obtener proyecto |
| POST | `/api/proyectos` | Crear proyecto (multipart/form-data) |
| PUT | `/api/proyectos/:id` | Actualizar proyecto |
| DELETE | `/api/proyectos/:id` | Eliminar proyecto |

### Lotes

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/proyectos/:id/lotes` | Listar lotes del proyecto |
| POST | `/api/proyectos/:id/lotes` | Crear lote |
| PUT | `/api/lotes/:id` | Actualizar lote |
| DELETE | `/api/lotes/:id` | Eliminar lote |

## Estructura de Datos

### Proyecto
```json
{
  "nombre": "Rio Verde Bloque A",
  "descripcion": "Plano del bloque A",
  "archivo_svg": "plano.svg",
  "ancho": 816,
  "alto": 1056
}
```

### Lote
```json
{
  "nombre": "Lote A-1",
  "coordenadas": [[x1,y1], [x2,y2], ...],
  "color": "#e94560",
  "color_relleno": "#2d4769",
  "opacidad": 0.3
}
```
