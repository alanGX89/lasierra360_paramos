# Diagramas de flujo — LaSierra360

Diagramas de cada rol y sus casos de uso, más el flujo completo de la app
móvil. Hechos en **Mermaid** (texto plano, líneas rectas con `curve: linear`).

## Cómo verlos

- **VSCode:** instala la extensión "Markdown Preview Mermaid Support" y abre
  cada `.md` con `Ctrl+Shift+V` (vista previa).
- **GitHub:** se renderizan solos si subes estos archivos al repo.
- **Editar:** son bloques de texto ` ```mermaid ` — cualquier cambio de
  flujo se edita ahí mismo, no hay que rehacer un dibujo.

## Índice

| Archivo | Contenido |
|---|---|
| `01_flujo_gerente_ricardo.md` | Rol Gerente — aprobaciones, visión general, trazabilidad |
| `02_flujo_tecnico_agronomo_franklin.md` | Rol Técnico Agrónomo — OA, asignar análisis, trazabilidad, mapas |
| `03_flujo_administrador_mayerly.md` | Rol Administrador — notas de salida, descargos, devoluciones |
| `04_flujo_auxiliar_agronomo.md` | Rol Auxiliar Agrónomo — ejecución en campo (web, limitado) |
| `05_flujo_app_movil.md` | App móvil completa — login offline, tareas, evaluación, trazabilidad, sync |
| `06_flujo_devoluciones.md` | Ciclo de Devoluciones (DEV) — crear, aprobar/rechazar, procesar |
| `07_flujo_ortofotos_teselas.md` | De la foto de dron al mapa liviano por teselas (web + móvil) |

## Nota sobre permisos

Estos flujos reflejan lo que cada rol puede hacer según
`src/backend/config/roles.js` y los menús de `src/frontend/js/navigation.js`
al momento de generarlos. Si se agregan o quitan permisos más adelante, hay
que actualizar el diagrama correspondiente para que no quede desactualizado.
