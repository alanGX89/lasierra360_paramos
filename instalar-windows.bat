@echo off
chcp 65001 >nul
echo =====================================================
echo  INSTALADOR - Sistema de Ordenes LaSierra360
echo =====================================================
echo.

REM Verificar si Node.js está instalado
echo [1/5] Verificando Node.js...
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ ERROR: Node.js NO está instalado
    echo.
    echo Por favor, descarga e instala Node.js desde:
    echo https://nodejs.org/
    echo.
    echo Recomendado: Node.js v18 o superior LTS
    pause
    exit /b 1
)

echo ✅ Node.js detectado:
node --version
echo.

REM Verificar npm
echo [2/5] Verificando npm...
npm --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ ERROR: npm NO está disponible
    pause
    exit /b 1
)

echo ✅ npm detectado:
npm --version
echo.

REM Limpiar instalaciones previas
echo [3/5] Limpiando instalaciones previas...
if exist node_modules (
    echo Eliminando carpeta node_modules...
    rmdir /s /q node_modules
)
if exist package-lock.json (
    echo Eliminando package-lock.json...
    del package-lock.json
)
echo ✅ Limpieza completada
echo.

REM Instalar dependencias
echo [4/5] Instalando dependencias del proyecto...
echo Esto puede tomar varios minutos...
echo.
npm install
if %errorlevel% neq 0 (
    echo.
    echo ❌ ERROR: Falló la instalación de dependencias
    echo.
    echo Intentando con --legacy-peer-deps...
    npm install --legacy-peer-deps
    if %errorlevel% neq 0 (
        echo ❌ ERROR: No se pudieron instalar las dependencias
        pause
        exit /b 1
    )
)
echo.
echo ✅ Dependencias instaladas correctamente
echo.

REM Verificar instalación
echo [5/5] Verificando instalación...
if not exist node_modules (
    echo ❌ ERROR: node_modules no fue creado
    pause
    exit /b 1
)
if not exist node_modules\express (
    echo ❌ ERROR: Express no fue instalado correctamente
    pause
    exit /b 1
)
echo ✅ Verificación completada
echo.

REM Verificar base de datos
echo Verificando base de datos...
if not exist database (
    echo Creando carpeta database...
    mkdir database
)
if not exist database\ordenes.db (
    echo ⚠️  Base de datos no encontrada. Se creará al iniciar el servidor.
) else (
    echo ✅ Base de datos encontrada
)
echo.

REM Mostrar resumen
echo =====================================================
echo  INSTALACIÓN COMPLETADA EXITOSAMENTE
echo =====================================================
echo.
echo Dependencias instaladas:
echo   - Express (Servidor web)
echo   - SQLite3 (Base de datos)
echo   - Express-session (Sesiones)
echo   - Bcrypt (Encriptación)
echo   - Y todas las demás dependencias necesarias
echo.
echo =====================================================
echo  SIGUIENTE PASO: INICIAR EL SERVIDOR
echo =====================================================
echo.
echo Para iniciar el servidor, ejecuta:
echo   npm start
echo.
echo O simplemente haz doble clic en:
echo   iniciar-servidor.bat
echo.
echo El servidor estará disponible en:
echo   http://localhost:3000
echo.
echo =====================================================
echo.
pause
