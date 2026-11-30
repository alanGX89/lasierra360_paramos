#!/bin/bash

# Colores para mensajes
VERDE='\033[0;32m'
ROJO='\033[0;31m'
AMARILLO='\033[1;33m'
NC='\033[0m' # Sin color

echo "====================================================="
echo "  INSTALADOR - Sistema de Ordenes LaSierra360"
echo "====================================================="
echo ""

# Verificar si Node.js está instalado
echo "[1/5] Verificando Node.js..."
if ! command -v node &> /dev/null
then
    echo -e "${ROJO}❌ ERROR: Node.js NO está instalado${NC}"
    echo ""
    echo "Por favor, instala Node.js desde:"
    echo "https://nodejs.org/"
    echo ""
    echo "O usando tu gestor de paquetes:"
    echo "  Ubuntu/Debian: sudo apt install nodejs npm"
    echo "  Fedora: sudo dnf install nodejs npm"
    echo "  Arch: sudo pacman -S nodejs npm"
    echo ""
    echo "Recomendado: Node.js v18 o superior LTS"
    exit 1
fi

echo -e "${VERDE}✅ Node.js detectado:${NC}"
node --version
echo ""

# Verificar npm
echo "[2/5] Verificando npm..."
if ! command -v npm &> /dev/null
then
    echo -e "${ROJO}❌ ERROR: npm NO está disponible${NC}"
    exit 1
fi

echo -e "${VERDE}✅ npm detectado:${NC}"
npm --version
echo ""

# Limpiar instalaciones previas
echo "[3/5] Limpiando instalaciones previas..."
if [ -d "node_modules" ]; then
    echo "Eliminando carpeta node_modules..."
    rm -rf node_modules
fi
if [ -f "package-lock.json" ]; then
    echo "Eliminando package-lock.json..."
    rm -f package-lock.json
fi
echo -e "${VERDE}✅ Limpieza completada${NC}"
echo ""

# Instalar dependencias
echo "[4/5] Instalando dependencias del proyecto..."
echo "Esto puede tomar varios minutos..."
echo ""
npm install
if [ $? -ne 0 ]; then
    echo ""
    echo -e "${AMARILLO}⚠️  Intentando con --legacy-peer-deps...${NC}"
    npm install --legacy-peer-deps
    if [ $? -ne 0 ]; then
        echo -e "${ROJO}❌ ERROR: No se pudieron instalar las dependencias${NC}"
        exit 1
    fi
fi
echo ""
echo -e "${VERDE}✅ Dependencias instaladas correctamente${NC}"
echo ""

# Verificar instalación
echo "[5/5] Verificando instalación..."
if [ ! -d "node_modules" ]; then
    echo -e "${ROJO}❌ ERROR: node_modules no fue creado${NC}"
    exit 1
fi
if [ ! -d "node_modules/express" ]; then
    echo -e "${ROJO}❌ ERROR: Express no fue instalado correctamente${NC}"
    exit 1
fi
echo -e "${VERDE}✅ Verificación completada${NC}"
echo ""

# Verificar base de datos
echo "Verificando base de datos..."
if [ ! -d "database" ]; then
    echo "Creando carpeta database..."
    mkdir database
fi
if [ ! -f "database/ordenes.db" ]; then
    echo -e "${AMARILLO}⚠️  Base de datos no encontrada. Se creará al iniciar el servidor.${NC}"
else
    echo -e "${VERDE}✅ Base de datos encontrada${NC}"
fi
echo ""

# Hacer ejecutable el script de inicio
if [ -f "iniciar-servidor.sh" ]; then
    chmod +x iniciar-servidor.sh
    echo -e "${VERDE}✅ Script de inicio configurado${NC}"
fi

# Mostrar resumen
echo "====================================================="
echo "  INSTALACIÓN COMPLETADA EXITOSAMENTE"
echo "====================================================="
echo ""
echo "Dependencias instaladas:"
echo "  - Express (Servidor web)"
echo "  - SQLite3 (Base de datos)"
echo "  - Express-session (Sesiones)"
echo "  - Bcrypt (Encriptación)"
echo "  - Y todas las demás dependencias necesarias"
echo ""
echo "====================================================="
echo "  SIGUIENTE PASO: INICIAR EL SERVIDOR"
echo "====================================================="
echo ""
echo "Para iniciar el servidor, ejecuta:"
echo "  npm start"
echo ""
echo "O ejecuta directamente:"
echo "  ./iniciar-servidor.sh"
echo ""
echo "El servidor estará disponible en:"
echo "  http://localhost:3000"
echo ""
echo "====================================================="
echo ""
