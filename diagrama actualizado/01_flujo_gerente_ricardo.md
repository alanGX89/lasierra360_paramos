# Flujo — Gerente (Ricardo)

Rol: `gerente`. Aprueba OA y descargos, ve todo en modo lectura/aprobación,
gestiona inventario y ahora también ve la trazabilidad de campo.

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
flowchart TD
    A([Login web]) --> B[Dashboard]

    B --> C{Elige módulo}

    C --> D[Órdenes de Aplicación]
    D --> D1[Ver todas las OA]
    D1 --> D2{¿Aprobar u observar?}
    D2 -->|Aprobar| D3[OA pasa a Nota de Salida]
    D2 -->|Rechazar| D4[Vuelve al técnico con motivo]

    C --> E[Notas de Salida]
    E --> E1[Ver todas las NS]

    C --> F[Devoluciones / Descargos]
    F --> F1[Ver estado, historial]

    C --> G[Inventario]
    G --> G1[Cargar stock]
    G --> G2[Crear producto]
    G --> G3[Editar mapas de lotes]

    C --> H[Análisis Fitosanitario]
    H --> H1[Resumen de Análisis]
    H1 --> H2[Ver evaluación: fotos, audio, hallazgos]

    C --> I[Trazabilidad]
    I --> I1[Filtrar por persona / fecha]
    I1 --> I2[Ver recorrido en el mapa]
    I2 --> I3[Ver análisis ligado a ese recorrido]

    C --> J[Usuarios]
    J --> J1[Crear / editar usuarios]

    C --> K[Reportes]
    K --> K1[Reporte general]
