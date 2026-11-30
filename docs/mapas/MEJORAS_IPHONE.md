# Visor de mapas en iPhone

Implementado primero en el repositorio local y publicado el 2026-11-05.

El estilo anterior repartía la altura entre el mapa y dos paneles en flujo
vertical. El visor ahora mantiene el mapa ocupando el contenedor y superpone
los paneles en pantallas de hasta 768 px. Capas y Ubicar lotes quedan como
accesos compactos al cerrarlos; al abrir uno se contrae el otro y el contenido
se presenta en un panel inferior con desplazamiento y altura limitada.

Se ampliaron a 44 px los botones principales y el ojo de las capas, y se
agrandaron casillas y textos. Los buscadores usan 16 px para evitar el zoom
automático al enfocar campos pequeños en Safari. Los márgenes contemplan las
áreas seguras y el modo de pantalla completa usa altura dinámica. En móvil
se oculta el joystick para dejar espacio al desplazamiento táctil del mapa;
permanecen zoom, centrar y pantalla completa.

Archivos: `src/frontend/css/mapas.css`, `src/frontend/js/mapas.js` y
`src/frontend/views/erp/mapas/mapas.html`. No se modificaron las teselas ni
las 283 entradas del registro de capas.

Validación: sintaxis JavaScript y 15 escenarios en Chrome headless, con
anchos 375, 390, 430, 844 y 1366 px y estados cerrado, Capas abierto y Lotes
abierto. En el diseño móvil se comprobó que los paneles permanecen dentro
de la pantalla, que no se abren ambos a la vez y que el mapa mantiene la
altura disponible. Se probaron las funciones reales de alternancia con el
HTML y CSS del repositorio, sin cargar teselas ni iniciar sesión en la app.
Son pruebas de distribución emulada, no una comprobación en Safari/iPhone
físico. Evidencia: [VERIFICACION_IPHONE.json](VERIFICACION_IPHONE.json).

Se compararon las versiones anteriores de producción, se respaldaron los
tres archivos del repositorio y del contenedor y se desplegaron sin reiniciar
servicios. Se comprobaron por SHA-256 las tres respuestas públicas nuevas.
Respaldo: `/root/backups/mapas-iphone-20261105/`.
Resultado: [DESPLIEGUE_IPHONE.json](DESPLIEGUE_IPHONE.json).

Para verlo: volver a abrir el módulo Mapas en el iPhone y recargar la página.
