@echo off
chcp 65001 >nul
echo =====================================================
echo  INICIANDO SERVIDOR - LaSierra360
echo =====================================================
echo.

REM Verificar si Node.js está instalado
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ ERROR: Node.js NO está instalado
    echo.
    echo Por favor, ejecuta primero:
    echo   instalar-windows.bat
    echo.
    pause
    exit /b 1
)

REM Verificar si node_modules existe
if not exist node_modules (
    echo ❌ ERROR: Dependencias no instaladas
    echo.
    echo Por favor, ejecuta primero:
    echo   instalar-windows.bat
    echo.
    pause
    exit /b 1
)

REM Verificar si existe server.js
if not exist server.js (
    echo ❌ ERROR: server.js no encontrado
    echo.
    echo Asegúrate de estar en la carpeta correcta del proyecto.
    echo.
    pause
    exit /b 1
)

echo ✅ Verificaciones completadas
echo.
echo =====================================================
echo  SERVIDOR INICIANDO...
echo =====================================================
echo.
echo El servidor estará disponible en:
echo   📍 http://localhost:3000
echo.
echo Para detener el servidor:
echo   Presiona Ctrl + C
echo.
echo =====================================================
echo.

REM Iniciar el servidor
npm start
