# ADR-009: arquitectura de conductores, tuberías y ductos aeronáuticos

- **Estado:** PROPUESTA — NO APROBADA; no implementada.
- **Fecha:** 2026-11-16 (revisión de referencias y ampliación de modelo).
- **Ámbito:** modelo gráfico/documental y conectividad de conductores eléctricos, tuberías y ductos. No define comportamiento físico ni operativo.
- **Evoluciona:** ADR-001, ADR-003 y ADR-005; conserva esas decisiones históricas.

## Contexto

El CAD actual representa una conexión como un `dia.Link` de JointJS. La ruta Manhattan, vértices y atributos SVG residen en el grafo gráfico. En paralelo, `WireConnection` conserva `id`, extremos `{elementId, portId}`, `domain`, `interfaceId` opcional y `route: 'orthogonal'`. `deriveNetworks()` agrupa extremos por identidad, no por intersección geométrica. Las uniones explícitas se representan como celdas con `junctionData`; las intersecciones geométricas por sí solas no crean una unión.

El adaptador `connectionFromLink()` verifica que los extremos sean puertos o uniones explícitas y compara dominios/interfaces. Sin embargo, el contrato actual no distingue clases documentales de línea, referencias de continuidad fuera de hoja, cruces explícitos sin conexión, haces multifásicos, clases de conducción de fluidos o procedencia del patrón gráfico. La UI y `renderWireAnimation()` pueden superponer una animación SVG de demostración; esa capa no cambia la topología ni representa un cálculo físico.

`PhysicalDomain` y `ComponentDomain` incluyen energía eléctrica, señal eléctrica, electrónica, hidráulica, neumática, combustible, mecánica, térmica, control y datos. No incluyen lubricación. El contrato de puertos del catálogo contiene dominio, interfaz, rol, dirección/causalidad y restricciones, pero no es un contrato de segmentos de conducción.

## Fuentes y acceso a las cuatro capturas

Las cuatro capturas descritas en la revisión no están disponibles como imágenes originales en los adjuntos de esta tarea. En el proyecto existen `referencias/SIMBOLOGÍA Y ESQUEMÁTICOS AERONÁUTICOS Rev1.docx`, `Simbología Laser 1.pptx` y `Simbología.rar`; esos materiales generales no se identifican como las cuatro capturas enumeradas y no permiten reconstruir sus detalles. No se deben equiparar.

El DOCX sí contiene una sección **CABLEADO / CONDUCTORES** con texto sobre líneas sólidas y discontinuas, una sección **Conductores - cruces y empalmes de conductores**, y figuras incrustadas con cruces, fases A/B/C/N y una derivación. Esa fuente es evidencia secundaria independiente únicamente para los elementos que afirma; no demuestra que sea la captura 1 ni sustenta convenciones de las capturas 2–4. No se copiaron sus imágenes al repositorio ni a la biblioteca. El documento no se declara manual autorizado de mantenimiento ni fuente universal de convenciones de fabricante.

La correspondencia de abajo registra solo los temas expresamente indicados por el usuario y el nivel de acceso. Para verificación gráfica exacta, solicitar incorporar los cuatro originales al directorio `referencias/` o volverlos a adjuntar. Hasta entonces, todos los patrones específicos no observados permanecen `unknown`/`unvalidated`; no se dibujan ni publican estilos definitivos.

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

Propuesta para separar enlaces semánticos de las rutas y representar lubricación formalmente como dominio de conducción:

```ts
type ConveyanceDomain =
  | 'electrical_power' | 'electrical_signal' | 'electronic'
  | 'hydraulic' | 'pneumatic' | 'fuel' | 'lubrication'

type ConnectionEndpoint =
  | { kind: 'componentPort'; elementId: string; portId: string }
  | { kind: 'junction'; junctionId: string }
  | { kind: 'continuation'; referenceId: string; matchKey: string | null }
  | { kind: 'unresolved'; reason: string }

interface ConnectionEdge {
  id: string
  routeId: string | null
  domain: ConveyanceDomain
  functionClassId: string | null
  profileId: string | null
  interfaceId: string | null
  source: ConnectionEndpoint
  target: ConnectionEndpoint
  validation: 'valid' | 'invalid' | 'conditional' | 'not_evaluable'
}

interface JunctionNode {
  id: string
  domain: ConveyanceDomain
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

El ejemplo es un contrato propuesto, no código vigente. La función de línea (`functionClassId`) y el perfil documental (`profileId`) son independientes del dominio. `lubrication` requiere extender los dominios compartidos del CAD y catálogo mediante una versión de esquema compatible. Una conexión real en una intersección se expresa como `JunctionNode` explícita con aristas incidentes; una `VisualCrossing` solo documenta el cruce y no se convierte en junction. No se crea ni se elimina conectividad por proximidad, coincidencia o cambio de ruta.

Las redes serán resultados derivados de los endpoints/junctions explícitos y de compatibilidad declarada. Los segmentos gráficos que forman una ruta ortogonal no se convierten en varias conexiones semánticas solo por tener codos. Los cambios geométricos de ruta conservan IDs y bindings de endpoints. Los enlaces antiguos mantienen IDs y se leen mediante un adaptador legado.

### C. Comportamiento físico y operacional

- Los estados temporales pertenecen al runtime por ID de instancia/conexión y se superponen en una capa separada de la geometría original.
- `active`, `inactive` e `indeterminate` son estados de presentación mientras no exista motor. La capa base no se transforma ni se reinterpreta.
- Dirección calculada de corriente, flujo, presión, temperatura, falla o cortocircuito solo podrá mostrarse como resultado si un modelo aplicable produjo el resultado y la evaluación quedó identificada. Sin ello, se presenta como desconocido/no calculado o no se presenta.
- Un corto requiere una condición de falla declarada y evaluada; una animación o intersección dibujada no lo constituye.

## Correspondencia con las cuatro capturas aportadas

La columna «base observable» separa la descripción textual recibida de la inspección directa de píxeles. No se completan los detalles que requieren la captura original.

| Ref. | Tema descrito por el usuario | Base observable en esta revisión | Correspondencia y regla propuesta | Pendiente para validación |
|---|---|---|---|---|
| 1 | Convenciones de conductores eléctricos, cruces, empalmes y terminales. | Descripción textual del usuario disponible. Captura original no accesible. El DOCX local tiene una sección eléctrica relacionada, pero no se ha confirmado que sea esa captura. | La representación se vincula a un perfil eléctrico documentado; conexión por puertos/nodos/continuidades identificadas. Cruce limpio no une. | Contrastar geometría, trazos, marcadores y representación de terminales contra la imagen original; no trasladar automáticamente el DOCX. |
| 2 | Representaciones de líneas de un sistema hidráulico. | Solo descripción textual; no se observa la leyenda ni trazos de la captura. | Perfil `hydraulic` y `functionClassId` separados; funciones/patrones quedan desconocidos hasta leer la referencia. | Identificar patrones, grosores, funciones, repetición, extremos y nodos en la imagen/fuente original. |
| 3 | Esquema combinado de combustible, electricidad, indicaciones y conducción. | Solo descripción textual; el esquema original no está accesible. | Cada ruta conserva su dominio/perfil; coexistir en una hoja no combina dominios ni crea conectividad. | Determinar qué significan visualmente las conducciones e indicaciones y cómo se distinguen en la fuente. |
| 4 | Esquema de lubricación de motor/APU con leyenda de recorridos de aceite. | Solo descripción textual; leyenda y rutas no están visibles. | Incorporar formalmente `lubrication` como dominio, con funciones y estilos ligados a esa leyenda específica; no heredar automáticamente patrones hidráulicos. | Recuperar el original para nombrar las clases/rutas y su simbología sin reconstrucción. |

**Evidencia secundaria del DOCX, separada de las cuatro capturas:** el texto local describe línea sólida como cable continuo, línea discontinua cuando faltan terminaciones representadas con referencia al índice ATA, empalme con punto y cruce limpio sin unión. Sus figuras embebidas también muestran A/B/C/N, cruces y una derivación. Estos datos no se atribuyen a las capturas 2, 3 o 4, ni completan la captura 1 sin una comparación visual. No se ha verificado allí una leyenda hidráulica, de combustible ni de lubricación.

## Ficha de representación y clases de conexión propuestas

Cada entrada del registro de estilos debe definir una `ConnectionRepresentationProfile` con estos campos. Los tipos y propiedades son contratos editoriales propuestos, no presets ni trazos disponibles en la interfaz.

| Campo de ficha | Contenido requerido | Regla si no hay evidencia |
|---|---|---|
| Identidad | ID estable y nombre legible. | No usar nombre de clase como ID mutable. |
| Dominio físico | `electrical_power`, `electrical_signal`, `electronic`, `hydraulic`, `pneumatic`, `fuel` o `lubrication`, según la interfaz declarada. | `unknown` hasta clasificar con fuente/contexto. |
| Función | ID de clase dentro de un perfil documental (p. ej. suministro, presión, retorno, drenaje, ventilación, indicación). | Vocabulario extensible por perfil; ninguna función obtiene un patrón universal por su nombre. |
| Estilo vectorial | ID del estilo, primitiva/path, color y visibilidad, con cap/join/esquinas. | `styleId: null` / `unknown`, sin crear un dibujo de ejemplo que se confunda con convención. |
| Grosor | Valor y unidad/papel/escala en que se definió. | Valor no definido, no adivinar en SVG/CSS. |
| Patrón/repetición | Continuidad, dash, punto, doble, hatch o patrón repetitivo; largo, espacio, fase y período si la fuente los declara. | Tipo y parámetros `unknown`; no mapear guiones desde otra referencia. |
| Escala | Escala de dibujo, unidad y regla de escalado al zoom/exportar. | No fijar `non-scaling-stroke` ni valores de impresión sin una prueba fuente. |
| Extremos/marcadores | Terminaciones, flechas, conectores o marcador de referencia con geometría/IDs. | Ausencia no se interpreta como puerto abierto/cerrado. |
| Nodos/derivaciones | Política gráfica de cruce, empalme, junction y rama. | Solo conectividad explícita; apariencia pendiente de perfil. |
| Referencia documental | Documento, revisión, página, región/figura, fabricante/perfil y nota de procedencia. | Campos vacíos y condición `not_evaluable`; descripción del usuario se conserva como descripción, no como cita técnica. |
| Validación | Estado y evidencias/revisor: `unknown`, `draft`, `reviewed` o `validated`. | No se puede marcar validado solo por cambiar el estado del registro. |

| Clase propuesta (sin estilo definitivo) | Dominio | Funciones configurables | Topología/propiedades propias | Estado de referencia |
|---|---|---|---|---|
| Conductor eléctrico | `electrical_power` o `electrical_signal` | Clasificación documental propia del perfil | Puertos/continuidad, identificador de conductor, referencias de terminación; fases como miembros separados | Patrones a confirmar en captura 1 y fuente eléctrica específica. |
| Conducción hidráulica | `hydraulic` | Clase libre referenciada por perfil; presión/retorno/drenaje solo si la leyenda lo documenta | Extremos, uniones y ramas explícitas; propiedades físicas opcionales con unidades/fuente | Captura 2 descrita, imagen no disponible; estilo no definido. |
| Conducción de combustible | `fuel` | Clase libre referenciada por perfil, sin equipararla a una hidráulica | Binding independiente, interfaceId propia, uniones según fuente | Captura 3 descrita, imagen no disponible; estilo no definido. |
| Conducción de lubricación | `lubrication` (dominio propuesto) | Referenciar cada clase/ruta nombrada en la leyenda de aceite; no preasignar presión, alimentación o retorno | Perfil dedicado a motor/APU y su fuente, nodos y endpoints explícitos | Captura 4 descrita, imagen/leyenda no disponible; estilo y funciones no definidos. |
| Conducción neumática | `pneumatic` | Clase configurable de acuerdo con fuente aplicable | Interfaces, extremos, junctions/ramas; nunca se conecta a hidráulica por compartir “fluido” | Sin referencia visual disponible en las cuatro descripciones; estilo pendiente. |
| Haz trifásico/documental | Agrupación eléctrica | Nombres de fases y neutro configurables según fuente | Cada conductor/fase conserva ID, endpoints y red propios; el haz es agrupación visual solamente | DOCX local contiene una ilustración A/B/C/N, no atribuida a captura alguna. |
| Referencia fuera de hoja | Dominio de la conexión referida | Continuidad/sheet-reference según perfil | Clave y target documental; sin resolución remota queda no evaluable | Exige convención y destino de fuente. |
| Cruce / unión explícita | Dominio de las rutas | No es una clase de flujo; indica relación gráfica/topológica | Cruce no conectado mantiene redes separadas; unión usa `JunctionNode` e IDs de aristas incidentes | La captura 1 está descrita, no inspeccionada; DOCX local apoya separadamente punto/no punto. |
| Tira de terminales | Componente/representación documental, no dominio de línea | Designadores de tira/pin según fuente | Terminales con IDs separados; no hay continuidad automática entre posiciones vecinas | Captura 1 la describe, pero detalle gráfico pendiente. |

La función de cada conducción y su estilo se seleccionan independientemente. En particular, `pressure`, `return` y `drain` pueden clasificarse como funciones solamente si la fuente de ese perfil confirma los nombres; esos nombres no fijan por sí solos dash, grosor ni color.

## Patrones vectoriales y exportación

El contrato puede representar línea continua, discontinua, punteada, doble, tramado, patrón repetitivo, marcadores/anotaciones, cap/join y esquinas. Esto describe capacidades del modelo, no un catálogo de estilos aeronáuticos ya aprobado. No se crean presets ni se asignan valores concretos hasta cotejar una referencia visual y su perfil documental.

Cada parámetro debe portar unidad o base de escala documental. El zoom solo cambia la vista; no cambia el estilo persistido. SVG/PDF deben exportar la geometría y la definición versionada del patrón con IDs locales únicos. El modo de trazo escalable queda indefinido por perfil; no se adopta `non-scaling-stroke` como default. La fidelidad de pantalla e impresión requiere comparación visual y prueba exportada contra la fuente.

## Flujo de edición propuesto

El editor de rutas será una herramienta de conectividad semántica, distinta de la paleta de primitivas SVG:

1. El usuario elige una clase de conexión y un `ConnectionRepresentationProfile` ya revisado, o selecciona explícitamente un perfil provisional cuyo estilo aparece como desconocido. El dominio y la función se escogen en campos separados.
2. Para iniciar en un puerto, el puntero debe caer sobre un port ID del componente. El CAD crea una ruta gráfica y bindings de endpoints identificados. El validador consulta dominio, interfaceId, cardinalidad/multiplicidad y reglas declaradas; incompatibilidad o falta de datos detiene la conexión o la deja condicional/no evaluable. El punto visual no sustituye al port ID.
3. Clics sucesivos añaden waypoints geométricos. Arrastrar un waypoint cambia únicamente la ruta; los bindings semánticos a puerto/referencia permanecen estables. La ortogonalidad y el router son ajustes de trazado, no reglas de conectividad.
4. «Crear derivación» solicita elegir un punto/ruta y genera un `JunctionNode` explícito con ID, dominio y edges incidentes; todas las aristas afectadas se actualizan en una operación undo/redo. Una rama dibujada que no usa este comando queda como cruce visual/no conectado o sin clasificar.
5. «Cruzar sin conexión» registra los IDs de las rutas participantes y relación `not_connected`; no añade endpoints compartidos ni altera las redes. El arrastre o snapping coincidente nunca convierte el cruce en unión.
6. «Insertar referencia fuera de hoja» requiere una clave y destino documental seleccionados o permite guardarla como no resuelta. El estilo discontinuo, cuando un perfil lo indique, es una representación documental y no estado abierto del circuito.
7. El inspector de recorrido edita propiedades del perfil y anotaciones, no puertos maestros. Modificar nombre, patrón, escala o fuente no cambia topología. Cambiar dominio/interfaz sí pasa por validación y confirmación si vuelve incompatible un edge.
8. Seleccionar/mover un segmento ortogonal intermedio permite rerutearlo conservando los endpoints. Eliminar un vértice/waypoint simplifica geometría sin eliminar la conexión. Eliminar un tramo que tenga significado topológico es una operación diferente: exige confirmación y elimina/actualiza solo el `ConnectionEdge` correspondiente dentro de la misma transacción undoable; el resto de edges, nodos y referencias no afectados conserva sus IDs.
9. Cambiar de selección, hoja, zoom o modo visual no modifica conectividad. Los cambios geométricos y topológicos se guardan juntos en un snapshot versionado y se restauran de forma atómica con undo/redo.

## Estados, fallas y visualización

El documento y la UI deben mostrar por separado:

| Dimensión | Contenido | Puede cambiar la topología/base gráfica |
|---|---|---|
| Estado gráfico/documental | Perfil, estilo, etiquetas, referencias y validación de procedencia. | Puede cambiar el estilo al editar; nunca infiere conectividad o estado físico. |
| Estado de conectividad | Vínculos por IDs, estado de validación del edge, referencia remota resuelta/no resuelta. | Solo una operación explícita de topología lo cambia. |
| Estado operativo calculado | Resultado de modelo aplicable, con engine/version/input/provenance. Si falta cálculo: desconocido/no calculado. | Se muestra como overlay; no modifica ruta ni perfil. |
| Condición de falla | Declaración de escenario y resultado de evaluación independiente. Una falla declarada aún puede no estar evaluada. | No corta ni crea edges salvo que el modelo de falla evaluado lo ordene expresamente y se registre como resultado separado. |
| Animación/overlay | Preferencia visual, movimiento reducido, color/ritmo y estado de presentación. | Capa transitoria; no altera la línea documental, port IDs, red o condición calculada. |

Una línea discontinua documental no se anima como corriente/flujo. No se muestra corriente, aceite circulante, combustible, presión, temperatura, dirección o cortocircuito como real si no existe un motor y datos que soporten ese resultado. La animación de UI actual permanece expresamente visual/demostrativa.

## Compatibilidad y transición no destructiva

1. Mantener `WireConnection` y documentos `schemaVersion: 1` legibles. No convertir automáticamente enlaces existentes a una clase, patrón o referencia de continuidad.
2. Un adaptador de lectura representa los enlaces históricos con su aspecto actual y conserva `id`, endpoints, dominio, interfaz opcional, router y atributos gráficos serializados. La falta de procedencia/clase se marca `unknown`, no se rellena por inferencia.
3. Introducir `lubrication` y los perfiles en una extensión versionada compatible de los contratos de proyecto y catálogo. Antes de autoría, todos los parsers, validators, interacciones y exportadores deben reconocer el dominio nuevo sin convertir documentos antiguos.
4. `junctionData` histórico continúa válido con su dominio grabado; no se relabela ni se conecta a una red de lubricación durante migración. Los cruces históricos sin relación explícita no se reinterpretan como junction.
5. La migración de un documento solo ocurre en operación explícita, con vista de diferencias, preservación del original y round-trip de grafos, terminales, conexiones y hojas. Esta ADR no autoriza ni ejecuta migraciones.
6. Los estilos heredados y de fuente deben conservarse si ya existen; retirar una membresía, cambiar biblioteca, nivel o ATA no modifica topología ni runtime.

## Funciones existentes y faltantes

**Existente:** JointJS `dia.Link`, router Manhattan, extremos conectados a IDs de celda/puerto, rutas/atributos SVG en grafo, `WireConnection` paralelo, junction de ensayo explícita en dominio eléctrico, compatibilidad básica por dominio/interfaz/dirección, derivación de redes desde IDs y overlay de animación visual etiquetado/no calculado.

**Faltante:** catálogo validado de perfiles y funciones por fuente; fichas persistentes de representación; editor de rutas que permita iniciar desde puerto, añadir/mover waypoints, editar derivaciones/cruces, manejar referencias entre hojas y operar segmentos topológicos sin perder identidades; clases de conductor/fluido; modelo/render de continuidad fuera de hoja; cruce sin conexión; bundle de fases; terminal strips con pines independientes; soporte de proyecto/catálogo para `lubrication`; interoperabilidad SVG/PDF de patrones; validación integrada de multiplicidad/compatibilidad; pruebas de round-trip/migración. No está implementado un motor físico que calcule corriente, flujo, presión, temperatura o fallas.

**Dependencias:** incorporación y revisión de las cuatro capturas originales; resolución de fuentes/perfiles por dominio; IDs estables para rutas, nodes, refs y funciones; extensión versionada de tipos y parsers de proyecto/catálogo; interoperabilidad JointJS/SVG/PDF; validador semántico independiente del renderer; UX para endpoints, cruces, ramas, refs y estados; pruebas automatizadas y manuales de edición/movimiento/zoom/exportación. No ejecutar dependencia técnica o migración como parte de este ADR.

## Decisión propuesta

Adoptar el modelo de tres capas de esta ADR como destino de arquitectura: rutas y patrones documentales separados de las aristas/redes semánticas, y ambas separadas del runtime físico. Reutilizar JointJS solo para renderizar/editar rutas; no delegar en la geometría de JointJS la autoridad sobre conectividad. Aplicar perfiles de simbología por fuente y dominio, sin mapear patrones de un fabricante/documento a otro. No añadir simulación física a esta fase.

## Pruebas de aceptación futuras

No son pruebas ejecutadas; se exigirán al implementar en incrementos separados, después de revisar las referencias originales:

1. Para cada captura R1–R4, registrar origen, revisión, región, dominio, función y patrón observable con aprobación del usuario; si la imagen no determina un dato, permanece `unknown`.
2. Iniciar una conexión desde un puerto real; agregar/mover waypoints y cambiar zoom/pan; comprobar posición visible, endpoints vinculados por ID y sin unión por proximidad.
3. Crear una derivación explícita y verificar una sola `JunctionNode` con aristas incidentes. Dibujar un cruce no conectado y demostrar que sus dos redes siguen siendo distintas antes/después de mover, guardar y abrir.
4. Crear, resolver y dejar sin resolver una referencia fuera de hoja. El estilo de continuidad no altera apertura/cierre de una red por sí mismo.
5. Modificar una propiedad del perfil y confirmar que geometría semántica, IDs de puerto, funciones documentales y topología solo cambian en el alcance explícito elegido.
6. Seleccionar/mover/eliminar un waypoint y probar undo/redo sin pérdida de endpoints. Eliminar un tramo de conexión requiere comando topológico confirmado; comprobar que solo se quita el edge seleccionado y que referencias, junctions y demás edges se conservan correctamente.
7. Mantener A/B/C/N en redes independientes; nombres configurables conforme a su fuente, sin fusionar miembros por pertenecer a un bundle.
8. Verificar por separado hidráulica, neumática, combustible y lubricación. Rechazar interfaces/dominios incompatibles; comprobar la leyenda de lubricación motor/APU contra su captura real sin heredar patrones hidráulicos.
9. Verificar que estado gráfico, estado de conectividad, resultado operativo, fallo y animación se presentan de forma independiente. Sin modelo/entrada calculada no se muestra flujo/corriente/aceite/presión/temperatura ni corto como resultado real.
10. Exportar SVG/PDF a varios zoom y escalas y verificar legibilidad contra los perfiles revisados. Abrir y guardar documentos `schemaVersion: 1` confirmando IDs, geometría, terminales, conexiones, junctions y hojas sin reclasificación automática.

Antes de continuar con implementación, las cuatro imágenes originales deben adjuntarse o incorporarse en `referencias/` con nombres estables y su procedencia. Esta ADR permanece como PROPUESTA hasta una nueva revisión técnica y aprobación expresa.

## Rollback

Esta entrega solo añade documentación. Revertir únicamente el ADR y su entrada nueva en el registro. No hay cambios de código, catálogo, datos locales ni documentos de esquema que revertir.
