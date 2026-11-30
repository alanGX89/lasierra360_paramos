# ═══════════════════════════════════════════════════════════════════════
# DOCKERFILE - Sistema de Órdenes LaSierra360
# ═══════════════════════════════════════════════════════════════════════
#
# Imagen Docker para el Sistema de Órdenes de Aplicación Agrícola
#
# Construcción:
#   docker build -t lasierra360-ordenes .
#
# Ejecución:
#   docker run -p 3000:3000 -v lasierra360-data:/app/database lasierra360-ordenes
#
# ═══════════════════════════════════════════════════════════════════════

# Imagen base: Node.js 18 LTS Alpine (más ligera)
FROM node:18-alpine

# Python + pymupdf para extracción de PDFs georeferenciados (importar lotes)
# Versión fija: pymupdf 2.0 no trae paquete listo para Alpine y pide compilar
# (la imagen no tiene compilador); 1.28.2 es la que ya corre en producción.
RUN apk add --no-cache python3 py3-pip && \
    pip3 install --no-cache-dir pymupdf==1.28.2 --break-system-packages

# Metadatos de la imagen
LABEL maintainer="LaSierra360"
LABEL version="2.1.0"
LABEL description="Sistema de Órdenes de Aplicación Agrícola - LaSierra360"

# Establecer directorio de trabajo
WORKDIR /app

# Crear usuario no-root para seguridad
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copiar archivos de dependencias primero (mejor cache de Docker)
COPY package*.json ./

# Instalar dependencias de producción.
# npm ci garantiza reproducibilidad exacta desde package-lock.json.
# No se usa fallback a npm install para evitar builds con versiones distintas.
RUN npm ci --only=production --legacy-peer-deps

# Copiar el resto del código fuente
COPY . .

# Crear directorio para la base de datos con permisos correctos
# Directorios de archivos subidos: existen en la imagen con dueño nodejs para que
# el volumen que los persiste (docker-compose.prod.yml) nazca con permisos correctos
RUN mkdir -p /app/database \
             /app/public/uploads/fitosanitario/audio \
             /app/public/uploads/perfiles \
             /app/uploads/rasters /app/uploads/geojson && \
    chown -R nodejs:nodejs /app

# Cambiar a usuario no-root
USER nodejs

# Exponer el puerto de la aplicación
EXPOSE 3000

# Variables de entorno por defecto (secrets se configuran en Coolify/docker-compose)
ENV NODE_ENV=production
ENV PORT=3000
ENV DB_HOST=db
ENV DB_PORT=5432
ENV DB_NAME=LaSierra360
ENV DB_USER=postgres

# Healthcheck para verificar que la aplicación está funcionando
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/health || exit 1

# Comando para iniciar la aplicación
CMD ["node", "index.js"]
