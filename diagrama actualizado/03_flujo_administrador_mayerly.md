# Flujo — Administrador (Mayerly)

Rol: `administrador`. Crea Notas de Salida, aprueba/rechaza Devoluciones,
valida Descargos, gestiona inventario. También ve (solo lectura) Análisis
Fitosanitario y Trazabilidad.

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
flowchart TD
    A([Login web]) --> B[Dashboard]
    B --> C{Elige módulo}

    C --> D[Notas de Salida]
    D --> D1[Ver OA pendientes de despacho]
    D1 --> D2[Crear Nota de Salida]
    D2 --> D3[Entregar]

    C --> E[Descargos]
    E --> E1[Aprobar / rechazar descargos pendientes]

    C --> F[Devoluciones]
    F --> F1[Aprobar / rechazar devolución]

    C --> G[Tractores]
    G --> G1[Gestión de tractores]

    C --> H[Inventario]
    H --> H1[Cargar stock]
    H --> H2[Consultar stock]
    H --> H3[Carga desde Excel]
    H --> H4[Análisis de Stock]

    C --> I[Mapas]
    I --> I1[Ver Mapas — solo lectura]

    C --> J[Análisis Fitosanitario]
    J --> J1[Resumen de Análisis — solo lectura]

    C --> K[Trazabilidad]
    K --> K1[Ver recorridos — solo lectura]

    C --> L[Cosecha]
    L --> L1[Órdenes de Carga]
