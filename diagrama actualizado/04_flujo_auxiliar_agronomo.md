# Flujo — Auxiliar Agrónomo (web)

Rol: `auxiliar_agronomo`. En la web tiene un menú liviano, de solo consulta —
su trabajo real de campo pasa casi todo por la **app móvil**
(ver `05_flujo_app_movil.md`). Permisos base: `MAPAS_VER`, `TAREAS_VER`,
`TAREAS_EJECUTAR`.

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
flowchart TD
    A([Login web]) --> B[Dashboard]
    B --> C{Elige módulo}

    C --> D[Mis Tareas de Campo]
    D --> D1[Ver tareas que Franklin le asignó]
    D1 --> D2[Ver estado: pendiente / en proceso / completado]

    C --> E[Órdenes de Aplicación]
    E --> E1[Mis Órdenes]
    E --> E2[Aprobadas]

    D2 -.->|El trabajo real de campo| F([Continúa en la app móvil])
    F -.-> G[Ver 05_flujo_app_movil.md]
