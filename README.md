# 🌾 Sistema ERP Agrícola — LaSierra360

Sistema integral de gestión agrícola que combina órdenes de aplicación, control de inventario, mapas interactivos (LotMapper), gestión de tractores, devoluciones, descargos y notificaciones.

[![Version](https://img.shields.io/badge/version-3.0.0-green.svg)](https://github.com)
[![Node](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org)
[![PostgreSQL](https://img.shields.io/badge/postgresql-17-blue.svg)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/docker-ready-blue.svg)](https://www.docker.com/)

---

## 📋 Tabla de Contenidos

- [Características](#-características)
- [Tecnologías](#-tecnologías)
- [Requisitos](#-requisitos)
- [Inicio Rápido con Docker](#-inicio-rápido-con-docker-recomendado)
- [Inicio sin Docker (Node local)](#-inicio-sin-docker-node-local)
- [Usuarios y Roles](#-usuarios-y-roles)
- [Estructura del Proyecto](#-estructura-del-proyecto)
- [API](#-api)
- [Troubleshooting](#-troubleshooting)

---

## ✨ Características

- ✅ **Órdenes de Aplicación** con numeración secuencial por campaña
- ✅ **Control de Inventario** de agroquímicos con locking de concurrencia
- ✅ **Mapas Interactivos** (LotMapper) con dibujo de lotes sobre SVG
- ✅ **Gestión de Tractores y Fallas**
- ✅ **Devoluciones y Descargos**
- ✅ **Notificaciones Push** (Web Push)
- ✅ **Calendario de Cosechas**
- ✅ **Sesiones persistentes** en PostgreSQL (sobreviven reinicios)
- ✅ **Exportación** a PDF y Excel
- ✅ **Firmas digitales** en órdenes
- ✅ **Sistema de roles** con permisos granulares

---

## 🛠️ Tecnologías

### Backend
- **Node.js** v18+ con **Express.js**
- **PostgreSQL 17** como base de datos principal
- **connect-pg-simple** para sesiones persistentes
- **bcryptjs** para encriptación de contraseñas
- **pino** para logging estructurado
- **multer** para subida de archivos

### Frontend
- **Vanilla JavaScript** (ES6+)
- **CSS3** con variables CSS y diseño responsivo
- **jsPDF** para exportación a PDF
- **SheetJS** para exportación a Excel

### Infraestructura
- **Docker** + **Docker Compose** para contenedores
- **Nginx** como proxy inverso (en producción)
- **Healthcheck** con backoff exponencial en conexión DB

---

## 📦 Requisitos

| Herramienta | Versión mínima | Para qué |
|-------------|---------------|----------|
| Docker Desktop | >= 24 | Correr contenedores |
| Docker Compose | >= 2.0 | Orquestar servicios |
| Node.js | >= 18 | Solo si corres sin Docker |
| npm | >= 8 | Solo si corres sin Docker |
| Git | cualquiera | Clonar el repo |

---

## 🐳 Inicio Rápido con Docker (Recomendado)

Esta es la forma más rápida. Solo necesitas **Docker Desktop** instalado.

### 1. Clonar el repositorio

```bash
git clone <repository-url>
cd INFORME_DE_APLICACIONES
```

### 2. Crear el archivo de variables de entorno

```bash
# Linux / Mac
cp .env.example .env

# Windows (PowerShell)
Copy-Item .env.example .env
```

El `.env` ya viene preconfigurado para desarrollo local. No necesitas cambiar nada para empezar.

### 3. Levantar los contenedores

```bash
docker-compose -f docker-compose.dev.yml up
```

Esto descarga PostgreSQL, instala las dependencias de Node y arranca el servidor automáticamente.

### 4. Abrir el navegador

```
http://localhost:3000
```

### Comandos útiles

```bash
# Ver logs en tiempo real
docker-compose -f docker-compose.dev.yml logs -f

# Detener los contenedores
docker-compose -f docker-compose.dev.yml down

# Reset completo de base de datos (ELIMINA TODOS LOS DATOS)
docker-compose -f docker-compose.dev.yml down -v

# Reconstruir si cambias dependencias (package.json)
docker-compose -f docker-compose.dev.yml up --build
```

---

## 💻 Inicio sin Docker (Node local)

Usa este método solo si no tienes Docker o prefieres correr Node directamente.

### Requisitos previos
Debes tener **PostgreSQL 17** instalado y corriendo en tu máquina.

### 1. Clonar e instalar dependencias

```bash
git clone <repository-url>
cd INFORME_DE_APLICACIONES
npm install
```

### 2. Configurar variables de entorno

```bash
cp .env.example .env
```

Edita `.env` y cambia:
```env
DB_HOST=localhost        # en lugar de "db"
DB_PASSWORD=tu_password  # el de tu PostgreSQL local
```

### 3. Crear la base de datos en PostgreSQL

```sql
CREATE DATABASE "LaSierra360";
```

### 4. Iniciar el servidor

```bash
npm run dev
```

El sistema aplica las migraciones automáticamente al arrancar.

---

## 👥 Usuarios y Roles

Credenciales disponibles en desarrollo (creadas automáticamente al primer arranque):

| Usuario | Contraseña | Rol | Permisos principales |
|---------|------------|-----|---------------------|
| `admin` | `admin123` | sysadmin | Todo el sistema, gestión de usuarios |
| `ricardo` | `ricardo123` | gerente | Aprobar órdenes, gestionar inventario |
| `franklin` | `franklin123` | tecnico | Crear órdenes, devoluciones, descargos |
| `mayerly` | `mayerly123` | administrativa | Notas de salida, aprobar devoluciones |

---

## 📁 Estructura del Proyecto

```
INFORME_DE_APLICACIONES/
│
├── index.js                          # Punto de entrada
├── Dockerfile                        # Imagen Docker de producción
├── docker-compose.yml                # Producción (VPS)
├── docker-compose.dev.yml            # Desarrollo local
├── .env.example                      # Plantilla de variables de entorno ← COPIA ESTO
│
├── src/
│   ├── backend/
│   │   ├── server.js                 # Servidor Express + configuración
│   │   ├── init.js                   # Inicialización modular + migraciones
│   │   ├── config/
│   │   │   ├── database.js           # Pool PostgreSQL + reintentos
│   │   │   ├── roles.js              # Definición de permisos por rol
│   │   │   └── logger.js             # Logging con pino
│   │   ├── controllers/              # Lógica de negocio por módulo
│   │   ├── repositories/             # Acceso a datos (SQL)
│   │   ├── services/                 # Servicios (notificaciones, calendario)
│   │   └── routes/                   # Rutas API
│   │
│   ├── frontend/
│   │   └── views/                    # HTML del frontend
│   │
│   └── modules/
│       └── mapas/                    # Sistema LotMapper
│
├── database/
│   └── postgresql/                   # Scripts SQL de inicialización
│
├── public/
│   └── uploads/                      # Archivos subidos (persistido en volumen Docker)
│
└── tests/                            # Tests automatizados (Jest)
    ├── auth.test.js
    ├── health.test.js
    └── ...
```

---

## 🔌 API

### Autenticación

```http
POST /api/auth/login
Body: { "username": "admin", "password": "admin123" }

GET /api/auth/check
GET /api/auth/me
POST /api/auth/logout
```

### Health Check

```http
GET /api/health
# Respuesta: { "status": "ok", "db": "ok", "uptime": 120, "latency": 3 }
```

### Módulos principales

```http
GET  /api/ordenes
POST /api/ordenes
GET  /api/inventario/productos
GET  /api/mapas/proyectos
GET  /api/tractores
GET  /api/usuarios
```

---

## 🐛 Troubleshooting

### ❌ Error: `DB_PASSWORD es obligatorio`
Copiaste `.env.example` a `.env`? El archivo `.env` no se sube al repo por seguridad.
```bash
cp .env.example .env
```

### ❌ Error: `EADDRINUSE: address already in use :3000`
El puerto 3000 está ocupado. Libéralo:
```bash
# Windows
netstat -ano | findstr :3000
taskkill /PID <numero_pid> /F

# Linux/Mac
lsof -i :3000 | kill -9 $(lsof -t -i:3000)
```

### ❌ La app arranca pero dice `unhealthy`
Espera 30 segundos — el healthcheck tarda en verificar. Si sigue `unhealthy`:
```bash
docker logs lasierra360-app
```

### ❌ Los cambios en el código no se reflejan (Docker)
En desarrollo con `docker-compose.dev.yml` el código se monta en vivo. Si no se actualizan los cambios:
```bash
docker-compose -f docker-compose.dev.yml restart app
```

### ❌ Errores de conexión a la base de datos al arrancar
Normal en el primer arranque — PostgreSQL tarda unos segundos. El sistema reintenta automáticamente hasta 5 veces con espera progresiva.

### Ejecutar los tests

```bash
npm test
# o con detalle:
npm run test:verbose
```

---

## 📝 Changelog

### v3.0.0 (2026-05)
- 🔒 **Sesiones persistentes** en PostgreSQL (`connect-pg-simple`)
- 🔄 **Reintentos de conexión** con backoff exponencial
- 💾 **Volúmenes Docker** para uploads y mapas SVG
- 🩺 **Healthcheck corregido** a IPv4 (`127.0.0.1`)
- ✅ Suite de tests automatizados (68 tests)

### v2.1.0 (2026-01)
- 🐳 Dockerización completa del sistema
- 🚀 Scripts de instalación para Windows y Linux
- 📱 Página de órdenes responsiva

### v2.0.0 (2026-01)
- ✨ Integración del sistema de mapas LotMapper
- ✨ Migración de SQLite a PostgreSQL
- ✨ Arquitectura modular ERP

### v1.0.0 (2025-12)
- 🎉 Lanzamiento inicial

---

**Sistema LaSierra360** | v3.0.0 | 2026#   l a s i e r r a 3 6 0 _ p a r a m o s  
 