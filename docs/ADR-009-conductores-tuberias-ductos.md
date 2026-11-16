# ADR-009: arquitectura de conductores, tuberías y ductos aeronáuticos

- **Estado:** propuesta para revisión; no aprobada ni implementada.
- **Fecha:** 2026-11-15.
- **Ámbito:** modelo gráfico/documental y conectividad de conductores eléctricos, tuberías y ductos. No define comportamiento físico ni operativo.
- **Evoluciona:** ADR-001, ADR-003 y ADR-005; conserva esas decisiones históricas.

## Contexto

El CAD actual representa una conexión como un `dia.Link` de JointJS. La ruta Manhattan, vértices y atributos SVG residen en el grafo gráfico. En paralelo, `WireConnection` conserva `id`, extremos `{elementId, portId}`, `domain`, `interfaceId` opcional y `route: 'orthogonal'`. `deriveNetworks()` agrupa extremos por identidad, no por intersección geométrica. Las uniones explícitas se representan como celdas con `junctionData`; las intersecciones geométricas por sí solas no crean una unión.

El adaptador `connectionFromLink()` verifica que los extremos sean puertos o uniones explícitas y compara dominios/interfaces. Sin embargo, el contrato actual no distingue clases documentales de línea, referencias de continuidad fuera de hoja, cruces explícitos sin conexión, haces multifásicos, clases de conducción de fluidos o procedencia del patrón gráfico. La UI y `renderWireAnimation()` pueden superponer una animación SVG de demostración; esa capa no cambia la topología ni representa un cálculo físico.

`PhysicalDomain` y `ComponentDomain` incluyen energía eléctrica, señal eléctrica, electrónica, hidráulica, neumática, combustible, mecánica, térmica, control y datos. No incluyen lubricación. El contrato de puertos del catálogo contiene dominio, interfaz, rol, dirección/causalidad y restricciones, pero no es un contrato de segmentos de conducción.

## Material de referencia revisado

Se encontró `referencias/SIMBOLOGÍA Y ESQUEMÁTICOS AERONÁUTICOS Rev1.docx`. En su sección **CABLEADO / CONDUCTORES** y subsección **Conductores - cruces y empalmes de conductores** se revisaron las definiciones escritas y las figuras incrustadas correspondientes (`image99.png`, `image100.png`, `image101.png` dentro del paquete DOCX). No se copiaron las imágenes a la aplicación ni al repositorio. El documento de referencia no se declara manual autorizado de mantenimiento ni fuente universal de convenciones de fabricante.

La carpeta no contiene cuatro imágenes separadas que puedan identificarse como R1–R4. La tabla distingue cuatro convenciones del material encontrado, no cuatro activos independientes. La geometría visual exacta debe contrastarse con la página/región original antes de promover estilos al catálogo. Las figuras inspeccionadas que apoyan esa lectura incluyen cruce con punto/sin punto, conductores trifásicos A/B/C/N y una derivación con nodo.

## Separación obligatoria de capas

### A. Representación gráfica y documental

Propuesta de contratos independientes del renderer:

- `ConnectionRoute`: ID persistente, hoja, relación con el `graphLinkId` JointJS cuando exista, geometría/ruta, referencias de inicio y fin, `styleId`, anotaciones y procedencia. Los vértices de Manhattan son geometría; no son nodos topológicos.
- `LineStyleDefinition`: ID, patrón base, parámetros de trazo, escala, marcadores, uniones, esquinas, repetición y referencia de convención. El patrón es propiedad visual/documental, no propiedad del flujo.
- `LineClassDefinition`: clase nombrada por una norma/perfil documental y dominio aplicable. Ejemplos posibles incluyen suministro, presión, retorno o drenaje, pero sus significados y trazos solo se habilitan cuando una fuente aplicable los define.
- `ConductorBundle`: agrupación gráfica de miembros identificados (por ejemplo A, B, C y N) y sus etiquetas. La agrupación no une eléctricamente a los miembros.
- `ContinuationReference`: clave visible, documento/hoja/índice de destino y evidencia de procedencia. Un destino remoto no resuelto se marca incompleto/no evaluable; el estilo discontinuo no lo convierte por sí mismo en circuito abierto.
- `TerminalStripView`: grupo gráfico de terminales numerados/etiquetados. Cada terminal conserva ID propio; su adyacencia visual no implica continuidad entre pines.

Los IDs de la ruta gráfica y de la conectividad deben ser estables y relacionados por una referencia explícita. Una etiqueta o marcador de continuidad no es un endpoint físico hasta que se vincule a un destino semántico.

### B. Topología y conectividad

Propuesta para separar enlaces semánticos de las rutas:

```ts
type ConnectionEndpoint =
  | { kind: 'componentPort'; elementId: string; portId: string }
  | { kind: 'junction'; junctionId: string }
  | { kind: 'continuation'; referenceId: string; matchKey: string | null }
  | { kind: 'unresolved'; reason: string }

interface ConnectionEdge {
  id: string
  routeId: string | null
  domain: PhysicalDomain | 'lubrication'
  interfaceId: string | null
  source: ConnectionEndpoint
  target: ConnectionEndpoint
  validation: 'valid' | 'invalid' | 'conditional' | 'not_evaluable'
}

interface JunctionNode {
  id: string
  domain: PhysicalDomain | 'lubrication'
  point: { x: number; y: number }
  explicit: true
}

interface VisualCrossing {
  id: string
  routeIds: string[]
  point: { x: number; y: number }
  relation: 'not_connected' | 'unresolved'
}
```

El ejemplo es un contrato propuesto, no código vigente. `lubrication` requiere extender los dominios compartidos del CAD y catálogo mediante una versión de esquema compatible. Una conexión real en una intersección se expresa como `JunctionNode` explícita con aristas incidentes; una `VisualCrossing` solo documenta el cruce y no se convierte en junction. No se crea ni se elimina conectividad por proximidad, coincidencia o cambio de ruta.

Las redes serán resultados derivados de los endpoints/junctions explícitos y de compatibilidad declarada. Los segmentos gráficos que forman una ruta ortogonal no se convierten en varias conexiones semánticas solo por tener codos. Los cambios geométricos de ruta conservan IDs y bindings de endpoints. Los enlaces antiguos mantienen IDs y se leen mediante un adaptador legado.

### C. Comportamiento físico y operacional

- Los estados temporales pertenecen al runtime por ID de instancia/conexión y se superponen en una capa separada de la geometría original.
- `active`, `inactive` e `indeterminate` son estados de presentación mientras no exista motor. La capa base no se transforma ni se reinterpreta.
- Dirección calculada de corriente, flujo, presión, temperatura, falla o cortocircuito solo podrá mostrarse como resultado si un modelo aplicable produjo el resultado y la evaluación quedó identificada. Sin ello, se presenta como desconocido/no calculado o no se presenta.
- Un corto requiere una condición de falla declarada y evaluada; una animación o intersección dibujada no lo constituye.

## Correspondencia de cuatro convenciones documentales

| Ref. | Referencia encontrada | Requisito visual/documental | Regla de topología | Estado / límite |
|---|---|---|---|---|
| R1 | DOCX, **CABLEADO / CONDUCTORES**: cable representado con línea sólida de extremo a extremo. | Perfil de estilo puede describir continuidad gráfica conforme a esa fuente. | La continuidad se determina por endpoints/bindings; el sólido no crea nodos ni reemplaza IDs. | Definición textual encontrada; no registrar como estándar universal ni como cálculo de corriente. |
| R2 | Misma sección: línea discontinua cuando una o más terminaciones no se muestran; remite al índice ATA donde aparecen. | El estilo se vincula a una `ContinuationReference` y a una fuente/índice configurados. | No equivale a interrupción eléctrica. Si no se identifica el destino, conectividad queda pendiente/no evaluable. | Definición textual encontrada; el ID/índice destino debe capturarse explícitamente. |
| R3 | Sub-sección **Conductores - cruces y empalmes** y figura incrustada de cruces con punto/nudo (`image100.png`). | El marcador de punto se dibuja según el perfil documental aplicable. | El punto visible debe corresponder a una `JunctionNode` explícita; el dibujo por sí solo no genera la junction. | La fuente describe unión; el grafo semántico debe conservarla aunque cambie la apariencia. |
| R4 | Misma sub-sección y figura de cruce limpio sin punto (`image100.png`). | El cruce conserva visualmente líneas que se cruzan sin marcador de unión. | Rutas independientes permanecen en redes separadas, salvo que se conecten mediante endpoints/junction explícitos. | La fuente lo describe como no interconectado; una intersección de coordenadas no une redes. |

**Referencias visuales adicionales en el mismo documento:** `image99.png` muestra conductores identificados A, B, C y N; la especificación permite configurar nomenclatura y no fusionar las fases. `image101.png` muestra una derivación con punto. Estos elementos requieren correspondencia visual/revisión humana antes de incorporarse como plantilla. No se identificó en las referencias revisadas un patrón de línea universal para hidráulica, neumática, combustible o lubricación.

## Propiedades propuestas por herramienta

| Herramienta | Propiedades documentales/gráficas | Propiedades topológicas | Campos físicos opcionales |
|---|---|---|---|
| Conductor eléctrico | Perfil/fuente, clase documental, patrón, color, espesor, escala, etiqueta de conductor, marcador y referencia de continuidad. | Terminal inicial/final, junction o continuidad referenciada; dominio e interfaz; fase/conductor miembro. | Solo valores con nombre, unidad, límites y procedencia; por defecto ausentes/no validados. |
| Cruce sin unión | Rutas participantes, ubicación, estilo de cruce y perfil. | Relación explícita `not_connected`; no crea conexión. | Ninguno por defecto. |
| Empalme/unión | Marcador y geometría de nodo del perfil. | ID de `JunctionNode`, dominio e IDs de aristas incidentes. | Ninguno por defecto. |
| Tira de terminales | Símbolo/documentación de tira, etiquetas/índices de terminal. | IDs independientes por pin; cada continuidad se declara mediante conexión explícita. | Ninguno por defecto. |
| Referencia fuera de hoja | Clave, destino documental, ATA/hoja/índice según perfil y fuente. | Bindings a ambos extremos cuando se resuelvan; destino ausente permanece no evaluable. | Ninguno por defecto. |
| Tubería/ducto de fluido | Dominio, clase específica del perfil (p. ej. presión/retorno solo si la fuente lo declara), patrón, escala, etiquetas y procedencia. | Extremos, junctions/derivaciones explícitos, interfaz y compatibilidad de dominio. | Fluido, presión, caudal, temperatura, dirección y otras magnitudes solo con unidad, restricción y referencia verificable. |
| Haz multifásico | Grupo gráfico, etiquetas configurables A/B/C/N y referencia de convención. | Cada miembro tiene su propia ruta/topología; el haz es solo agrupación. | Ninguno por defecto. |

## Patrones vectoriales y exportación

La propuesta permite estilos reutilizables `solid`, `dashed`, `dotted`, `double`, `hatched` y patrón repetitivo definido por perfil, además de marcadores/anotaciones, cap/join y esquinas. La aplicación guarda una definición de estilo por ID y no expande visualmente el patrón a segmentos semánticos.

Los parámetros del patrón deben tener unidades de documento/impresión y escala/perfil definidos. El zoom solo cambia la vista; no cambia el estilo persistido. SVG/PDF deben exportar la misma geometría y definiciones de patrón con IDs locales únicos. El comportamiento de trazo no escalable queda como opción solo para anotaciones, no como default para conductores, hasta que el usuario apruebe una convención de dibujo. Legibilidad y fidelidad de impresión requieren prueba visual futura.

## Compatibilidad y transición no destructiva

1. Mantener `WireConnection` y documentos `schemaVersion: 1` legibles. No convertir automáticamente enlaces existentes a una clase, patrón o referencia de continuidad.
2. Un adaptador de lectura representa los enlaces históricos con su aspecto actual y conserva `id`, endpoints, dominio, interfaz opcional y router. La falta de procedencia se marca como `unknown`, no se rellena por inferencia.
3. Introducir nuevos contratos en un cambio separado con versión y validación explícitas. La extensión de `lubrication`, estilos documentales, continuation references y crossing relation necesita parser/exporter compatibles antes de habilitar herramientas de autoría.
4. La migración de un documento solo ocurre en una operación explícita, con vista de diferencias, preservación del original y round-trip de grafos, terminales, conexiones y hojas. Esta ADR no autoriza ni ejecuta migraciones.
5. Los estilos heredados y de fuente deben conservarse si ya existen; retirar una membresía, cambiar biblioteca, nivel o ATA no modifica topología ni runtime.

## Funciones existentes y faltantes

**Existente:** JointJS `dia.Link`, router Manhattan, extremos conectados a IDs de celda/puerto, rutas/atributos SVG en grafo, `WireConnection` paralelo, junction de ensayo explícita en dominio eléctrico, compatibilidad básica por dominio/interfaz/dirección, derivación de redes desde IDs y overlay de animación visual etiquetado/no calculado.

**Faltante:** catálogo de perfiles documentales y procedencia por línea; clases de conductor/fluido; entidad y render de referencia fuera de hoja; modelo explícito de cruce sin unión; bundle de fases; terminal strips con pines independientes; topología de fluidos con `lubrication`; interoperabilidad SVG/PDF de patrones repetitivos; validaciones de multiplicidad/compatibilidad integradas; pruebas de round-trip de nuevos contratos y migración. No está implementado un motor físico que calcule corriente, flujo, presión o fallas.

**Dependencias:** resolución gráfica/autorización de fuente y perfil; IDs de ruta/nodo/ref estables; contrato versionado del proyecto; unión de catálogo de interfaces/dominios; renderer vectorial/exportador; validación semántica independiente de JointJS; UX para endpoints, cruces, referencias y estados indeterminados; pruebas automatizadas y manuales de edición/movimiento/zoom/exportación.

## Decisión propuesta

Adoptar el modelo de tres capas de esta ADR como destino de arquitectura: rutas y patrones documentales separados de las aristas/redes semánticas, y ambas separadas del runtime físico. Reutilizar JointJS solo para renderizar/editar rutas; no delegar en la geometría de JointJS la autoridad sobre conectividad. Aplicar perfiles de simbología por fuente y dominio, sin mapear patrones de un fabricante/documento a otro. No añadir simulación física a esta fase.

## Verificación/aceptación futura

Antes de aprobar implementación, revisar las cuatro referencias visuales originales junto con el usuario, definir cómo se representa una terminación no visible y validar cada clase de línea de fluidos contra su fuente documental. Después, exigir pruebas de: dos redes que se cruzan sin unión; unión explícita que persiste al mover/rerutear; referencia de continuidad resoluble/no resoluble; fases A/B/C/N independientes; tuberías de dominios incompatibles rechazadas; SVG/PDF con patrones legibles a varios zoom/escala; round-trip de proyecto anterior sin cambios de topología.

## Rollback

Esta entrega solo añade documentación. Revertir únicamente el ADR y su entrada nueva en el registro. No hay cambios de código, catálogo, datos locales ni documentos de esquema que revertir.
