# Flujo — App Móvil (Flutter)

Herramienta de captura offline para técnicos y auxiliares en el campo.
Cubre: login sin internet, tareas asignadas, evaluación fitosanitaria,
mapa con trazabilidad, y sincronización con el servidor.

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
flowchart TD
    A([Abrir app]) --> B{¿Ya inició sesión antes en este celular?}

    B -->|No, primera vez| C{¿Hay internet?}
    C -->|Sí| D[Login contra el servidor]
    D --> E[Se guarda el hash de la sesión localmente]
    C -->|No| F[No puede entrar — necesita internet la primera vez]

    B -->|Sí, ya inició antes| G{¿Hay internet ahora?}
    G -->|Sí| D
    G -->|No| H[Login offline: valida contra el hash guardado]
    H --> E

    E --> I[Home]
    I --> J[Restaura recorrido activo si la app se cerró a mitad de camino]

    I --> K{Elige acción}

    K --> L[Mis Tareas]
    L --> L1[Lista de tareas asignadas por Franklin]
    L1 --> L2[Abrir tarea]
    L2 --> L3{¿Un punto o varios?}
    L3 -->|Un punto| M[Navegar directo — botón habilitado]
    L3 -->|Varios puntos| M2[Elegir punto en el mapa de la tarea]
    M --> N[Nueva Evaluación]
    M2 --> N

    K --> O[Mapa de Lotes]
    O --> O1[Ver mi ubicación — pin verde con halo]
    O --> O2{¿Qué hace?}
    O2 -->|Tocar cualquier punto del mapa| P[Registrar análisis ahí mismo — sin tarea asignada]
    P --> N
    O2 -->|Activar mi recorrido| Q[TrackingService graba la ruta en verde]
    Q --> Q1[Sigue grabando aunque salga de la pantalla del mapa]
    Q1 --> Q2[Cada análisis que hace deja un pin blanco con check]
    Q2 --> R{¿Detener recorrido?}
    R -->|No| Q1
    R -->|Sí| S[Recorrido se guarda localmente]

    N --> N1[Formulario: evaluador, estadio, variedad, hallazgos]
    N1 --> N2[Hallazgos: plaga / enfermedad / maleza + foto + nivel]
    N2 --> N3[Nota de voz opcional]
    N3 --> N4[Guardar evaluación localmente — SQLite]
    N4 --> N5{¿Hay internet?}
    N5 -->|Sí| T[Sube al servidor: POST /evaluaciones]
    N5 -->|No| U[Queda en cola de sincronización]

    S --> S1{¿Hay internet?}
    S1 -->|Sí| V[Sube el recorrido: POST /recorridos con local_uuid]
    S1 -->|No| U

    U --> W[SyncService detecta reconexión]
    W --> T
    W --> V

    T --> X[Aparece en Resumen de Análisis de la web]
    V --> Y[Aparece en Trazabilidad de la web]
