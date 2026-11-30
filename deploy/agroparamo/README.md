# AgroParamo: despliegue manual en VPS

Destino: **https://agroparamo.hswaretecnologia.com**.

Clona una sola carpeta en el VPS (si ya existe, entra en ella y usa `git pull`):

```bash
cd /opt
git clone https://github.com/alanGX89/lasierra360_paramos.git agroparamo
cd agroparamo
bash deploy/agroparamo/configurar.sh
```

Este despliegue utiliza exclusivamente `docker-compose.agroparamo.yml` y el
proyecto Compose `agroparamo`. No uses el Compose predeterminado ni el de
LaSierra360 para instalar AgroParamo.

| Recurso | AgroParamo |
| --- | --- |
| Puerto de aplicación en el VPS | `127.0.0.1:3018` |
| Contenedores generados | `agroparamo-app-1`, `agroparamo-db-1` |
| Red privada de Compose | `agroparamo_default` |
| Base de datos | `AgroParamo`, usuario `agroparamo`, PostgreSQL 17 con PostGIS |
| Volúmenes | `agroparamo_pgdata`, `agroparamo_user_uploads`, `agroparamo_cartography`, `agroparamo_map_images` |
| Sesión del navegador | `agroparamo.sid`, cookie de este host, HTTPS |

No comparte redes, credenciales ni volúmenes con LaSierra360 u otros proyectos.
PostgreSQL no publica ningún puerto del VPS. El puerto 3018 no figura ocupado
en la lista de contenedores proporcionada; el script comprueba su disponibilidad
actual antes del despliegue. No para servicios ni ejecuta `prune`.

## 1. Preparación

En el VPS, comprueba Docker Compose v2, espacio y memoria disponible:

```bash
docker compose version
free -h
df -h
sudo ss -ltnp '( sport = :80 or sport = :443 or sport = :3018 )'
```

Los límites de ejecución son 768 MiB para la aplicación y 512 MiB para la base.
La construcción necesita memoria y espacio adicionales. Conserva margen para
las aplicaciones existentes.

Clona una sola vez, sin crear previamente otra carpeta con el mismo nombre:

```bash
git clone https://github.com/alanGX89/lasierra360_paramos.git
cd lasierra360_paramos
bash deploy/agroparamo/configurar.sh
```

El script genera contraseñas aleatorias en `.env.agroparamo` con permisos `600`.
No las subas a Git. Para consultar la contraseña inicial del usuario `admin`:

```bash
nano .env.agroparamo
```

El administrador se crea únicamente si aún no existe. Reiniciar no restablece
su contraseña. Cambiar la variable en `.env.agroparamo` tampoco cambia la
contraseña de una cuenta ya creada.

## 2. Arranque aislado

```bash
bash deploy/agroparamo/desplegar.sh
```

Inicializa una base nueva y sus tablas; no carga los scripts `seed_ns_*` ni las
superficies específicas de La Sierra. El proyecto cartográfico inicial se llama
AgroParamo y comienza sin lotes. Los módulos y tablas restantes se conservan.
Los archivos GIS locales no se copian desde esta computadora ni desde otros
contenedores: se cargan en la nueva instalación.

El script valida la configuración, comprueba el puerto, construye la imagen y
espera la salud de los dos servicios. Para revisar el estado:

```bash
docker compose --env-file .env.agroparamo -p agroparamo -f docker-compose.agroparamo.yml ps
docker compose --env-file .env.agroparamo -p agroparamo -f docker-compose.agroparamo.yml logs --tail=100 app db
curl -f http://127.0.0.1:3018/api/health
```

Una inicialización SQL fallida deja la base sin el marcador de salud y bloquea
el arranque de la aplicación. Revisa los logs; no borres volúmenes para intentar
arreglarla sin comprobar primero si contienen datos.

## 3. DNS y Nginx

### Si el primer arranque falló en la migración 018

El error `relation "ordenes_carga" does not exist` se corrige con el
prerrequisito `017_prerrequisitos_app.sql`. Para recuperar la base parcialmente
inicializada, desde la carpeta del repositorio:

```bash
git pull --ff-only origin main
bash deploy/agroparamo/recuperar-db.sh
bash deploy/agroparamo/desplegar.sh
```

La recuperación hace un respaldo privado, crea la tabla faltante y continúa
desde 018. No vuelve a ejecutar 001 (que contiene instrucciones destructivas),
no borra volúmenes y se niega a actuar si la aplicación ya está funcionando o
la inicialización ya está marcada como completa. Si falla, conserva el error
y revisa la salida antes de continuar.

Crea un registro DNS `A` para `agroparamo.hswaretecnologia.com` apuntando a la
IPv4 pública del VPS. Si existe un registro `AAAA`, también debe apuntar al VPS
correcto o eliminarse si no utilizas IPv6.

La plantilla supone **Nginx instalado en el host**, con `sites-available` y
`sites-enabled`. Comprueba qué proceso atiende 80/443. Si los administra otro
proxy, no arranques otro Nginx ni reemplaces su configuración: configura en ese
proxy un nuevo dominio dirigido a `127.0.0.1:3018`.

Con Nginx del host confirmado, instala un archivo NUEVO para AgroParamo:

```bash
sudo nginx -t
sudo test ! -e /etc/nginx/sites-available/agroparamo && \
sudo test ! -L /etc/nginx/sites-available/agroparamo && \
sudo test ! -e /etc/nginx/sites-enabled/agroparamo && \
sudo test ! -L /etc/nginx/sites-enabled/agroparamo && \
sudo install -m 644 deploy/agroparamo/nginx.conf /etc/nginx/sites-available/agroparamo && \
sudo ln -s /etc/nginx/sites-available/agroparamo /etc/nginx/sites-enabled/agroparamo && \
sudo nginx -t && sudo systemctl reload nginx
```

Si alguno de los dos `test` falla, detente e inspecciona el archivo existente
antes de continuar; no lo sobrescribas. No modifiques los sitios actuales.

## 4. HTTPS

Con el DNS ya resuelto hacia el VPS y Certbot con el plugin de Nginx instalado:

```bash
sudo certbot --nginx -d agroparamo.hswaretecnologia.com --redirect
curl -f https://agroparamo.hswaretecnologia.com/api/health
```

Nginx reenvía `Host` y `X-Forwarded-Proto`. La sesión de producción usa cookie
segura y necesita HTTPS para iniciar sesión; una prueba de login solo por HTTP
puede no conservar la sesión. No publiques directamente el puerto 3018.

## 5. Comprobación funcional

1. Inicia sesión por HTTPS con la cuenta generada.
2. Deben aparecer solo **Ver Mapas** y **Editor de Lotes**.
3. Crea un lote de prueba y comprueba que se conserva después de reiniciar
   exclusivamente el servicio `app` de este proyecto.
4. Comprueba que `/api/ordenes`, `/api/inventario/productos` y `/api/usuarios`
   responden `403`, incluso con sesión de administrador.
5. Sin sesión, `/api/mapas/proyectos` y las teselas privadas deben responder `401`.

El visor satelital utiliza Esri World Imagery con su atribución visible, sin
credenciales de Mapbox. Las ortofotos, GeoJSON y capas propias siguen en Mapas.
El análisis Sentinel es opcional y necesita sus credenciales; no es requisito
para dibujar o consultar lotes. No se habilitan las capas de Monitoreo ni la
creación de órdenes desde Mapas.

## Actualizaciones y respaldo

Antes de actualizar, respalda PostgreSQL y los cuatro volúmenes de AgroParamo.
Ejemplo de respaldo de la base a una carpeta privada fuera del repositorio:

```bash
mkdir -p "$HOME/backups-agroparamo"
chmod 700 "$HOME/backups-agroparamo"
docker compose --env-file .env.agroparamo -p agroparamo -f docker-compose.agroparamo.yml exec -T db pg_dump -U agroparamo -d AgroParamo -Fc > "$HOME/backups-agroparamo/db-$(date +%Y%m%d-%H%M%S).dump"
git pull --ff-only origin main
bash deploy/agroparamo/desplegar.sh
```

`pg_dump` no incluye archivos subidos: respalda también los volúmenes de archivos.
No uses `down -v`, `docker system prune` ni comandos sobre otros proyectos.

El acceso depende de `APP_PROFILE=mapas`, configurado en este Compose. El código
de los módulos originales permanece disponible; el perfil completo es `full`.

## Validación antes del primer lanzamiento

Se comprueban localmente los controles HTTP con Supertest y la configuración de
Compose. El build y la inicialización PostgreSQL/PostGIS deben verificarse en un
host con Docker Engine disponible. Ejecuta primero el arranque aislado y revisa
su salud antes de habilitar el dominio.

Las pruebas de acceso y de prevención de conflictos se ejecutan sin base de datos:

```bash
npm ci
npm run test:agroparamo
```

Referencias: [aislamiento por proyecto en Docker Compose](https://docs.docker.com/compose/how-tos/project-name/),
[PostGIS para PostgreSQL 17](https://github.com/postgis/docker-postgis),
[proxy HTTP de Nginx](https://nginx.org/en/docs/http/ngx_http_proxy_module.html).
