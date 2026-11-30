#!/bin/bash

# Colores para mensajes
VERDE='\033[0;32m'
ROJO='\033[0;31m'
AZUL='\033[0;34m'
NC='\033[0m' # Sin color

echo "====================================================="
echo "  INICIANDO SERVIDOR - LaSierra360"
echo "====================================================="
echo ""

# Verificar si Node.js está instalado
if ! command -v node &> /dev/null
then
    echo -e "${ROJO}❌ ERROR: Node.js NO está instalado${NC}"
    echo ""
    echo "Por favor, ejecuta primero:"
    echo "  ./instalar-linux.sh"
    echo ""
    exit 1
fi

# Verificar si node_modules existe
if [ ! -d "node_modules" ]; then
    echo -e "${ROJO}❌ ERROR: Dependencias no instaladas${NC}"
    echo ""
    echo "Por favor, ejecuta primero:"
    echo "  ./instalar-linux.sh"
    echo ""
    exit 1
fi

# Verificar si existe server.js
if [ ! -f "server.js" ]; then
    echo -e "${ROJO}❌ ERROR: server.js no encontrado${NC}"
    echo ""
    echo "Asegúrate de estar en la carpeta correcta del proyecto."
    echo ""
    exit 1
fi

echo -e "${VERDE}✅ Verificaciones completadas${NC}"
echo ""
echo "====================================================="
echo "  SERVIDOR INICIANDO..."
echo "====================================================="
echo ""
echo "El servidor estará disponible en:"
echo -e "  ${AZUL}📍 http://localhost:3000${NC}"
echo ""
echo "Para detener el servidor:"
echo "  Presiona Ctrl + C"
echo ""
echo "====================================================="
echo ""

# Iniciar el servidor
npm start
