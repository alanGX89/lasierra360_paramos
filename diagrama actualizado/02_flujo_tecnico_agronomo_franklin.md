# Flujo — Técnico Agrónomo (Franklin)

Rol: `tecnico_agronomo`. Es quien más módulos usa: crea OA, ejecuta en
campo, asigna análisis a auxiliares, ve toda la trazabilidad y administra
los mapas de lotes.

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
flowchart TD
    A([Login web]) --> B[Dashboard]
    B --> C{Elige módulo}

    C --> D[Órdenes de Aplicación]
    D --> D1[Nueva OA]
    D1 --> D2[OA enviada al Gerente]
    D2 --> D3{¿Aprobada?}
    D3 -->|Sí| D4[Pasa a Notas de Salida]
    D3 -->|No| D5[Corregir y reenviar]

    C --> E[Notas de Salida / Devoluciones]

    C --> F[Descargos]
    F --> F1[Nuevo descargo]
    F --> F2[Validar descargos pendientes]

    C --> G[Análisis Fitosanitario]
    G --> G1[Resumen de Análisis]
    G1 --> G1a[Ver evaluación completa]
    G1a --> G1b[Ver recorrido en el mapa]

    G --> H[Asignar Análisis]
    H --> H1[Tocar el mapa: 1 o varios puntos]
    H1 --> H2[Elegir auxiliar o asignarse a sí mismo]
    H2 --> H3[Tarea creada]
    H3 --> H4{Auxiliar ejecuta en la app móvil}
    H4 --> H5[Evaluación llega al Resumen de Análisis]

    G --> I[Trazabilidad]
    I --> I1[Filtrar por persona / fecha]
    I1 --> I2[Ver capa del recorrido]
    I2 --> I3[Ver análisis ligado]

    C --> J[Mapas de Lotes]
    J --> J1[Ver Mapas]
    J --> J2[Editor de Lotes]
    J2 --> J2a[Importar DXF]
    J2 --> J2b[Importar PDF georreferenciado]
    J2 --> J2c[Ortofotos GeoTIFF]
    J2 --> J2d[PNG Georreferenciado]
    J2 --> J2e[Cargar Polígonos GeoJSON]

    C --> K[Calendario / Precipitaciones]
    C --> L[Inventario: Análisis de Stock]
