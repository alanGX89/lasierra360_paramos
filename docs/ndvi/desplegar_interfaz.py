"""Despliega SOLO el selector NDVI sobre las versiones previamente comparadas.

Ejecutar en el servidor tras copiar mapas.js y mapas.html a esta carpeta.
Respalda repositorio y contenedor; no reinicia servicios.
"""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess

base = Path(__file__).resolve().parent
repo = Path('/root/produccion/clientes/ricardo/lasierra360_02')
files = [
    ('src/frontend/js/mapas.js', '6c181eaee660a150766ccb4d6f7f13302f0d50acb46dc31298f0bd1959ec13a6'),
    ('src/frontend/views/erp/mapas/mapas.html', '7dce604f51327d39c49e4a10ae8d83d9df793cd35de5f68ee93ae9811070db32'),
]
for relative, expected in files:
    current = repo/relative
    assert hashlib.sha256(current.read_bytes()).hexdigest() == expected, 'El repositorio cambio: '+relative
    remote = subprocess.check_output(['docker', 'exec', 'lasierra360-app', 'sha256sum', '/app/'+relative]).decode().split()[0]
    assert remote == expected, 'El contenedor cambio: '+relative
    assert (base/current.name).is_file()
    shutil.copy2(current, base/(current.name+'.repo.anterior'))
    subprocess.run(['docker', 'cp', 'lasierra360-app:/app/'+relative, str(base/(current.name+'.contenedor.anterior'))], check=True)
subprocess.run(['docker', 'cp', str(base/'mapas.js'), 'lasierra360-app:/tmp/ndvi-mapas-validar.js'], check=True)
subprocess.run(['docker', 'exec', 'lasierra360-app', 'node', '--check', '/tmp/ndvi-mapas-validar.js'], check=True)
for relative, _ in files:
    current = repo/relative
    pending = current.with_name(current.name+'.ndvi-nuevo')
    shutil.copy2(base/current.name, pending)
    shutil.copymode(current, pending)
    os.replace(pending, current)
    target = '/app/'+relative
    subprocess.run(['docker', 'cp', str(current), 'lasierra360-app:'+target+'.ndvi-nuevo'], check=True)
    subprocess.run(['docker', 'exec', 'lasierra360-app', 'mv', target+'.ndvi-nuevo', target], check=True)
    expected = hashlib.sha256(current.read_bytes()).hexdigest()
    remote = subprocess.check_output(['docker', 'exec', 'lasierra360-app', 'sha256sum', target]).decode().split()[0]
    assert remote == expected
print('INTERFAZ_NDVI_PUBLICADA')
