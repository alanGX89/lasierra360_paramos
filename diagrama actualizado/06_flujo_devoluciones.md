# Flujo — Devoluciones (DEV)

Ciclo completo: el técnico devuelve productos no usados de una Nota de
Salida ya entregada; administración aprueba/rechaza; si se aprueba, los
productos regresan al inventario.

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
flowchart TD
    A([Técnico agrónomo]) --> B[Nueva Devolución]
    B --> C[Elegir una NS ya entregada]
    C --> D[GET /api/notas-salida/:id]
    D --> E[Se listan los productos despachados en esa NS]
    E --> F[Marcar cuáles devolver y en qué cantidad]
    F --> G{¿Al menos 1 producto con cantidad > 0?}
    G -->|No| F
    G -->|Sí| H[POST /api/devoluciones/desde-ns/:nsId]

    H --> I[DevolucionService.crearDesdeNS]
    I --> J{¿La NS existe y está entregada?}
    J -->|No| K[Error: NS no encontrada / no entregada]
    J -->|Sí| L[Construir Devolucion en memoria]
    L --> M[Devolucion.validar]
    M --> N{¿Válida? nota_salida_id, fecha, motivo, items}
    N -->|No| O[Error: lista de motivos de rechazo]
    N -->|Sí| P[DevolucionRepository.crear — transacción]

    P --> Q[Generar numero_dev con contador anual]
    Q --> R[INSERT devoluciones + items]
    R --> S[Estado inicial: pendiente]

    S --> T([Administrador / Mayerly])
    T --> U[Aprobar Devoluciones]
    U --> V{¿Aprobar o rechazar?}
    V -->|Rechazar| W[POST /:id/rechazar + motivo]
    W --> X[Estado: rechazada]
    V -->|Aprobar| Y[POST /:id/aprobar]
    Y --> Z[Estado: aprobada]
    Z --> AA[POST /:id/procesar]
    AA --> AB[Productos reingresan al inventario]
    AB --> AC[Estado: procesada]
