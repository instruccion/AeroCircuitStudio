# ADR-005: conectividad e indicación visual de señales

- **Estado:** incremento local parcial, 2026-11-14.

## Diagnóstico

JointJS Community 4.3.4 representa un conductor como `dia.Link`; extremos identifican `cell id + port id`, mientras router/vértices solo describen geometría. El documento semántico `WireConnection` conservaba extremos, dominio, ruta ortogonal e ID, pero no persistía el tipo de interfaz ni una identidad independiente de red. `deriveNetworks()` agrupa por identidad de endpoints, no por cruce geométrico. El catálogo ya tiene puertos con dominio, interfaz, rol, dirección, restricciones y multiplicidad; el adaptador CAD proyecta una parte de esos datos a los puertos del lienzo.

La biblioteca JointJS permanece como renderer. La operación semántica de inserción se mantiene en `connectivity/`, independiente de JointJS; una función adaptadora aplica el resultado al grafo.

## Decisiones de este incremento

1. `WireConnection.interfaceId` es opcional para poder leer documentos anteriores. Las conexiones nuevas toman la interfaz declarada por terminales cuando existe; no se infiere una interfaz solo desde el dominio al planear una inserción.
2. `planSeriesInsertion()` exige cable con interfaz declarada, extremos de terminales (no unión), geometría marcada como simple por el llamador, ausencia de ramas en ambos terminales y un par de puertos pasivos/bidireccionales del mismo dominio e interfaz.
3. Si hay varios pares de puertos, devuelve `ambiguous`; el llamador debe proporcionar IDs seleccionados. `applySeriesInsertion()` sustituye el link en un batch del grafo, mantiene el ID original en el primer tramo y usa ID nuevo para el segundo. Si hay error restaura el snapshot previo del grafo.
4. El gesto drop detecta un único link cercano con ruta SVG de un solo segmento, sin vértices y con distancia limitada. Presenta tarjeta de vista previa con símbolo, posición y terminales; si hay varios pares pasivos compatibles exige elegir uno. La confirmación usa batch del grafo, actualiza conexiones semánticas y registra un único snapshot de historial. Cruces sobrepuestos, ramas y uniones no se insertan automáticamente.
5. La animación es overlay SVG adjunto a la ruta de una vista JointJS. Color, velocidad, sentido y estado son preferencias de presentación temporales y no entran al JSON, catálogo o runtime Interacción V1. El estado `active` significa “animación visual activada”, no corriente/flujo calculado. `indeterminate` es una marca visual y `inactive` retira la capa. Se respeta `prefers-reduced-motion`.
6. `LogicValue` distingue `0`, `1`, `unknown` y `high_impedance`. `evaluateAnd()` es únicamente lógico-demostrativo; `createAndGatePorts(n)` crea una topología genérica configurable sin imponer convención lógica, magnitudes ni validación.

## Límites y siguientes decisiones

- `WireConnection` antiguo puede carecer de `interfaceId`; esos conductores permanecen utilizables y se rechazan para inserción en serie hasta que exista una declaración explícita.
- La detección UI acepta solo rutas SVG sencillas M-L; una ruta ortogonal con esquinas o router Manhattan se rechaza aunque sea técnicamente segmentable. No se han implementado puntos de reanclaje para rutas personalizadas.
- La vista previa es una tarjeta previa a la confirmación, no una figura fantasma que siga el cursor. Puertos dirigidos input/output de una puerta lógica no participan en el plan de inserción en serie; se acepta el caso de ensayo pasivo de dos terminales.
- El snapshot del documento de diseño no guarda preferencias de animación; al recargar se restablecen los valores visuales de la sesión.
- La UI coordina la sustitución semántica/gráfica en un snapshot undo/redo; una prueba de navegador para el gesto drop todavía está pendiente.
- Sin motor de simulación, estados lógicos y animación nunca se traducen a cantidades físicas.

## Reversión

Desactivar y retirar el control de animación sin cambiar documentos. `interfaceId` puede permanecer opcional al revertir el adaptador. No borrar ni migrar automáticamente proyectos guardados.
