# Respaldos de producción — LaSierra360

Los datos de producción (en especial el **Inventario General**, que tiene datos reales) viven en dos
volúmenes de Docker: `lasierra360-pgdata` (la base) y `lasierra360-uploads` (fotos y audios).
Reconstruir la app no los toca. **Nunca** usar `docker compose ... down -v`: la `-v` borra los volúmenes.

## Hacer un respaldo

En el servidor, desde la carpeta del proyecto:

```bash
cd ~/produccion/clientes/ricardo/lasierra360_02
bash scripts/respaldo-produccion.sh
```

Queda en `~/respaldos/lasierra360/<fecha_hora>/` con la base completa, el Inventario General aparte,
las fotos y un `resumen.txt` con los conteos. Hacerlo **siempre antes** de:

- un despliegue (`git pull` + `up -d --build app`);
- correr un script de carga (`volcar-inventario-excel.js`, `cargar-*.js`);
- cualquier cambio a mano en la base.

## Respaldo diario automático

```bash
mkdir -p ~/respaldos/lasierra360
crontab -e
# agregar esta línea (todos los días a las 02:00):
0 2 * * * bash /root/produccion/clientes/ricardo/lasierra360_02/scripts/respaldo-produccion.sh >> /root/respaldos/lasierra360/respaldo.log 2>&1
```

Se guardan los últimos 14 días. Revisar de vez en cuando `~/respaldos/lasierra360/respaldo.log`.

**Copia fuera del servidor:** si el servidor falla, los respaldos en él se pierden también. Bajar
de vez en cuando la última carpeta a otra máquina, por ejemplo desde tu PC:

```powershell
scp -r root@76.13.233.243:/root/respaldos/lasierra360/<fecha_hora> D:\respaldos\lasierra360\
```

## Restaurar (primero en una base de prueba)

Restaurar siempre primero en una **base aparte** y revisar que esté bien. Ejemplo con el respaldo
`2026-10-22_0200`:

```bash
R=~/respaldos/lasierra360/2026-10-22_0200
docker exec lasierra360-db createdb -U postgres prueba_restauracion
docker exec -i lasierra360-db pg_restore -U postgres -d prueba_restauracion --no-owner < $R/base_completa.dump
docker exec lasierra360-db psql -U postgres -d prueba_restauracion -c "SELECT count(*) FROM inv_gral_items"
# comparar con $R/resumen.txt; al terminar:
docker exec lasierra360-db dropdb -U postgres prueba_restauracion
```

### Recuperar solo el Inventario General

Si solo se dañó el Inventario General, se recuperan sus tablas sin tocar el resto. **Hacer antes un
respaldo del estado actual** (puede servir) y coordinarlo, porque reemplaza esas tablas:

```bash
bash scripts/respaldo-produccion.sh          # estado actual, por si acaso
R=~/respaldos/lasierra360/<fecha_hora_bueno>
docker exec -i lasierra360-db pg_restore -U postgres -d LaSierra360 --clean --if-exists --no-owner < $R/inventario_general.dump
```

Las fotos se recuperan desde `uploads.tar.gz` (carpeta `inventario-general/`). Las fotos quitadas
desde la app no se borran: quedan en `public/uploads/inventario-general/_papelera/`.
