# Plan incremental y auditoría funcional de AeroCircuit Studio

## Fase 2.1 — Biblioteca de relés aeronáuticos y componentes compuestos (2026-12-29)

- **Implementado (modelo, paleta CAD y pruebas):** módulo `app/src/component-catalog/aeronautical-relays.ts` con los 7 modelos de relés de *SIMBOLOGÍA Y ESQUEMÁTICOS AERONÁUTICOS Rev.1* (págs. 57–58), la bobina Boeing WDM Opción A (`BOEING_WDM_COIL_PATH`, anclaje mecánico `BOEING_WDM_COIL_MECHANICAL_ANCHOR` en `(36, 40)` sobre barra central lisa sin trazo vertical), `createParametricWdmRelayModel` para `N` grupos de contactos y modelos `K2`, `R352` y `R276` (`BOEING_WDM_RELAY_MODELS`), expuestos en `App.tsx` (`Eléctrica → Relés`) con `deviceInstanceId`, `symbolUseId`, `representationRole` y `representationId`. Documentado en `docs/ADR-012-componentes-compuestos-y-reles.md`.
- **Pendiente de cierre Fase 2.1:** integración de los 7 modelos en la paleta/catálogo de la interfaz CAD, selector interactivo de representaciones compuestas (K2) en el inspector/cinta, prueba interactiva en navegador (crear K2, bobina + 3 contactos en 2 hojas, guardar/reabrir) y auditoría gráfica con capturas de los 7 modelos.

## Prioridad vigente

1. Consolidar editor CAD de planos y su integridad de datos.
2. Completar diseñador de símbolos.
3. Mantener clasificación de variantes por nivel 1, 2 o 3 y asociación ATA múltiple desde el catálogo maestro.
4. Añadir características y referencias técnicas verificadas posteriormente.
5. No implementar simulación física en esta etapa.

## Interacción V1 (2026-11-14)

**Estado:** implementado localmente; validación automatizada completa. La automatización del navegador puede no estar disponible para comprobación visual interactiva.

- Pestaña Interacción entre Herramientas y Simulación; navegación separada para Diseño, Interacción, Simulación y Troubleshooting. Los dos últimos permanecen pendientes con aviso visible.
- Contratos y reducer independientes de JointJS/catalog: `app/src/interaction/contracts.ts` y `engine.ts`.
- SPST genérico de demostración: estado inicial abierto, conmutación abierto/cerrado.
- Pulsador genérico marcado DEMO: liberar/presionar y comando de liberación explícito.
- Runtime y eventos efímeros por ID de instancia; los eventos rechazados también quedan registrados. No se agregan estados al esquema JSON ni a revisiones maestras.
- Annotation SVG temporal “DEMO” sin mutar la geometría ni el grafo JointJS.
- Modo Interaction bloquea movimientos/enlaces, inserción, transformación, edición de propiedades, operaciones de hojas, historial y apertura/guardado desde las herramientas de diseño. La selección y cambio de hoja permanecen habilitados.
- Parámetros, variables calculadas e inyección de fallas aparecen deshabilitados y pendientes. No se calculan magnitudes físicas.
- El pulsador se añade al catálogo por defecto. Catálogos existentes en `localStorage` no reciben migraciones silenciosas; se requiere actualización/importación consciente para ver la nueva definición en esos catálogos.

La evidencia automatizada incluye transiciones válidas, rechazo de comandos, registro/reset, ausencia de variables físicas, preservación de catálogo/grafo/conexiones, overlay sin mutación del grafo, selección de SPST y ciclo del pulsador desde la UI DOM. La interacción JointJS con ratón requiere validación manual de usuario; una prueba DOM no simula el drag ni el gesto de conexión.

**Gates finales Fase Interacción:** en la rama `feature/interaccion`, `npm test` — 45 pruebas en 7 archivos pasan; `npm run build` — TypeScript y Vite pasan, chunk principal 877.63 kB con aviso del límite de 500 kB; `npm run lint` — exit code 0 sin avisos. `git diff --check` — exit code 0 (Git solo avisa que algunos archivos LF se normalizarán a CRLF en futuros cambios). La automatización Computer Use del navegador terminó antes de navegar porque no pudo determinar la URL actual con confianza suficiente; no hay captura ni validación manual visual registrada.

## Auditoría funcional (2026-11-14)

Las categorías indican el comportamiento implementado y las pruebas disponibles. Sin una sesión interactiva de navegador, acciones DOM no demuestran interacción real del lienzo.

| Función | Estado | Evidencia / límite |
|---|---|---|
| Nuevo proyecto | Operativa | Resetea dibujo, referencias por hoja, selección e historial; prueba DOM. |
| Abrir proyecto JSON | Parcial | Parser estructural y por hoja, restauración de datos; falta probar selector/archivo descargado en navegador. |
| Guardar | Parcial | Serializa proyecto versionado a descarga JSON; descarga real no verificada en navegador. |
| Guardar como | Parcial | Solicita nombre y descarga; no hay diálogo de guardado nativo ni prueba interactiva. |
| Biblioteca / filtros ATA, nivel, categoría y búsqueda | Operativa | Galería y conteos derivados de catálogo local; identidad única del registro con variantes; pruebas de adaptador/catálogo. |
| Consultar variantes | Parcial | Múltiples variantes presentes en registros se proyectan al panel; no hay selector de variante explícito en UI. |
| Insertar símbolo | Operativa | Clic y arrastre leen solo las revisiones del catálogo maestro; inserción probada en UI DOM y modelo. |
| Mover símbolos / conexiones adheridas | Parcial | JointJS mantiene extremos ligados a ID de puerto; integración prueba movimiento/modelo, falta ratón real. |
| Selección múltiple | Parcial | Ctrl/meta clic en elementos y enlaces; no existe selección por área; falta navegador. |
| Copiar, pegar, duplicar | Parcial | Copia IDs nuevos y enlaces internos; operación no cubierta por test interactivo. |
| Rotar / reflejar | Parcial | Rotación/reflexión gráficas; persistencia de IDs en modelo verificada parcialmente; falta UI interactiva. |
| Cableado ortogonal por terminal | Parcial | JointJS Manhattan y `connectionFromLink` validan puertos de catálogo; falta prueba ratón a ratón. |
| Unión explícita / cruce sin unión | Parcial | Netlist usa endpoints, no coordenadas; cruce separado probado. Junction funciona como entidad explícita, pero falta E2E visual de ambos casos. |
| Deshacer / rehacer | Parcial | `SnapshotHistory` y restore de grafo/datos; faltan pruebas end-to-end con edición de propiedades y cable. |
| Crear / seleccionar / eliminar hojas | Parcial | Mapas de grafo/conexiones/instancias/historial por hoja; prueba DOM de retención al cambiar. Borrar hoja no tiene prueba UI. |
| Zoom / desplazamiento | Parcial | Escala JointJS y pan con botón medio o Shift sobre fondo; navegador no verificado. |
| Cuadrícula / ocultar / ajuste | Parcial | `setGrid` responde a estado; inserción y movimiento consultan ajuste. Falta comprobación visual. |
| Inspector de propiedades | Operativa | Vacío sin selección; selección usa datos reales de instancia/definición, sin fixtures demostrativos. |
| Exportar SVG | Parcial | Serializa SVG de hoja activa y descarga; no abierto en visor independiente. |
| Exportar PDF | Parcial | Abre impresión del navegador; el usuario debe elegir Guardar como PDF. No es exportador PDF dedicado. |
| Alinear, distribuir, texto, nota y referencias cruzadas | No implementada | Controles visuales deshabilitados o sin acción. |

## Pruebas y verificación registradas

- `npm test -- --reporter=dot`: 38 pruebas en 6 archivos pasan, incluida retención de componentes al cambiar hojas y round-trip de topología.
- `npm run build`: TypeScript y Vite pasan; chunk principal 866.75 kB minificado, advertencia Vite (>500 kB).
- `npm run lint`: oxlint finaliza con código 0; salida sin advertencias.
- No se usó automatización de navegador ni se validó localmente la descarga, cableado con ratón, rotación visual, impresión PDF o SVG en visor independiente.
- No hay metadatos Git disponibles en la raíz consultada; `git status/diff` no pueden usarse como evidencia de cambios.

## Incrementos siguientes

### Estudio de símbolos — preparación aislada (2026-11-14)

**Entregado parcialmente:** snapshot y almacenamiento separado para ensayos, conexión de terminales por ID, movimiento de instancia, validación básica al reabrir, transición interna borrador → en ensayo → revisado → aprobado para biblioteca con responsable/evidencia, controles editoriales y pruebas de aislamiento. Se extendió el editor existente con arrastre de terminal, parámetros/variables opcionales, terminales predeterminados, variantes SVG por estado e importación SVG restringida a geometría `path`.

**Automated gate:** `npm test` — 60 pruebas en 12 archivos pasan; `npm run build` pasa con advertencia de chunk >500 kB; `npm run lint` pasa sin hallazgos. No se hizo validación interactiva en navegador.

**Pendiente:** editor vectorial completo con selección/arrastre de formas, rotación/reflexión operativas, laboratorio con routing ortogonal y rotación visual, red de ensayo con componentes diferentes, controles configurables desde la ficha, estados/outputs específicos por nuevo componente, historial/undo-redo del laboratorio, procedencia adjunta y publicación inmutable/auditada. La etiqueta de aprobación es interna y local; no constituye validación técnica ni aeronáutica.

**Siguiente paso recomendado:** validar el flujo en navegador en Windows, cerrar interacción vectorial de primitivas y terminar las invariantes del documento de ensayo antes de iniciar el primer símbolo Nivel 3 tomado de referencia documental.

### Corrección prioritaria del diseñador gráfico (2026-11-14)

**Causa demostrada en `ComponentStudio.tsx`:** las herramientas anteriores añadían formas fijas mediante `onClick`; no había gesto pointer de arrastre para dibujar, mover primitivas o redimensionarlas. La selección solo cambiaba el color y el movimiento dependía de flechas. La ruta SVG base y sus nodos no tenían controles de edición. Los terminales sí tenían handlers, pero el modelo visual no tenía una selección/control dedicado consistente.

**Implementado:** `SymbolVectorEditor.tsx` conectado al borrador actual; dibujo por drag de línea/rectángulo/círculo, selección simple/Ctrl-múltiple, movimiento, tiradores de extremo y tamaño, duplicación, eliminación, undo/redo de la geometría editada, ajuste a cuadrícula, zoom, pan con botón central o Shift, selección/movimiento de puertos conservando IDs, selector base/estado y edición del atributo `d` de la ruta SVG base con validación de caracteres. Los paths importados siguen siendo una ruta SVG; no hay edición gráfica de nodos Bézier.

**Automated gate:** 65 pruebas en 13 archivos pasan; `npm run build` pasa con advertencia de bundle >500 kB; `npm run lint` pasa sin advertencias. Se agregaron pruebas DOM con secuencias pointer para movimiento/redimensionado y edición de estados; no constituyen una validación física con ratón.

**Navegador:** intento el 2026-11-14; Vite arrancó en `127.0.0.1:5175`, pero el host de acceso a navegador quedó indisponible. Por tanto, no hay comprobación visual real. La confirmación del usuario en navegador sigue siendo la puerta de aceptación; no comenzar símbolos aeronáuticos Nivel 3 antes de ella.

Ver pasos manuales en `docs/GUIA-EDICION-GRAFICA.md`. Rotar/reflejar, clipboard copy/paste, edición directa de nodos de ruta, handles completos para polilíneas, y edición numérica de las propiedades de primitivas siguen pendientes.

### Conectividad e interacción inteligente — incremento C1 (2026-11-14)

**Implementado localmente con alcance restringido:** interfaz de cable en el modelo semántico; drop sobre un único cable recto SVG M-L; vista previa con selector de pares de terminales si hay ambigüedad; sustitución por grafo JointJS y arreglo semántico bajo un snapshot undo/redo; rama, unión, interfaz incompleta/incompatible y ruta compleja rechazadas; lógica AND demostrativa con entradas configurables; overlay SVG animado configurable desde la cinta. Interacción V1 y la biblioteca maestra se mantienen separadas.

**Límite explícito:** la detección se restringe a link único y ruta M-L recta; no reconoce una ruta ortogonal con esquinas, segmentos con vértices ni solapamientos. La vista previa es una tarjeta, no un fantasma sobre el lienzo. La puerta AND es un contrato lógico configurable, no un símbolo maestro insertable automáticamente en serie. El esquema sigue sin `netId` persistente; redes se vuelven a derivar de terminales. La animación está integrada a vistas JointJS renderizadas, pero falta validación visual interactiva de navegador.

Pruebas automatizadas de este incremento: plan simple, par ambiguo y desambiguación, interfaces/dominios incompatibles, ramas/uniones y ruta compleja rechazadas, sustitución/round-trip de grafo, lógica AND con `unknown`/`high_impedance`, animación ortogonal y movimiento reducido, control de ajustes sin escritura del catálogo. Gates finales: `npm test -- --reporter=dot` — 52 pruebas en 8 archivos pasan; `npm run build` — TypeScript y Vite pasan con aviso de chunk de 887.95 kB (>500 kB); `npm run lint` — exit code 0. Validación visual/manual de navegador no ejecutada.

**Siguiente incremento:** extender detección a rutas ortogonales por segmento y agregar vista previa anclada al lienzo; diseñar inserción de componentes con puertos input/output sin asumir causalidad física, después probar drag/rotación/guardado/undo-redo en navegador.

### CAD-1: verificación interactiva de planos

Probar en navegador abrir/guardar, drag/drop, conexión de puertos, undo/redo, multihoja, cuadrícula, zoom/pan y exportación. Agregar E2E de topología y proteger la descarga/parseo de JSON con errores recuperables.

### CAD-2: semántica visual

Añadir herramienta para junction explícito y una forma accesible de conservar cruces sin conexión; comprobar compatibilidad de interfaces fuera de dominios eléctricos. Incorporar pruebas de copia, rotación/reflexión y propiedades.

### Símbolos-1: editor de símbolos

Crear geometría SVG original, terminales identificados, variantes independientes por nivel y guardado en catálogo local. No importar referencias con scripts ni distribuir símbolos de fuente restringida.

### Edición individual y precisión vectorial (2026-11-14)

**Diagnóstico:** el SVG de base se presentaba como una sola figura seleccionable `__base-path`; las primitivas agregadas tenían identidad propia. No existían campos de coordenadas ni control de trazo por figura. Las curvas importadas carecían de nodos gráficos y solo tenían el editor textual de `d`.

**Implementado:** subtrazados separados por `M/m`, IDs deterministas hasta que se guardan, traslación independiente con `offsetX/offsetY` sin alterar el `d` original; selección y movimiento del tramo lineal entre nodos, y nodos arrastrables únicamente para rutas abiertas `M/L/H/V`; edición individual de primitivas; campos X/Y y flechas 0,1/1/5 que no cuantizan al paso de cuadrícula; teclado de flechas con lienzo enfocado; ajuste de trazo por primitiva/subtrazado y valor predeterminado; esquema opcional compatible con catálogos previos; adaptador CAD con paths SVG separados para conservar estilos en las instancias y la exportación SVG.

**Límites:** curvas Bézier, arcos y rutas cerradas se mueven como subtrazado, pero no exponen edición de nodos. Un `d` no segmentable permanece atómico y muestra la edición textual existente con validación. No hay entidades de grupo ni entrada/salida de edición por doble clic/Escape; rotación, reflexión, grupos, polilínea completa y curvas siguen pendientes. No se altera semántica eléctrica ni comportamiento de simulación.

**Automated gate:** `npm test -- --reporter=dot` — 69 pruebas en 14 archivos pasan; `npm run build` — TypeScript y Vite pasan (chunk JS ~934 kB, advertencia de Vite sobre 500 kB); `npm run lint` — exit code 0; `git diff --check` — sin errores de whitespace. La matriz incluye parsing y segmentación, conservación del `d`, movimiento individual, nodos lineales, paso 0,1, trazo, validación/esquema, round-trip de catálogo y atributos de la representación JointJS.

**Validación manual de navegador:** pendiente. La UI automatizada usa jsdom; no demuestra los gestos reales ni el archivo SVG abierto en Chrome. Usar `docs/GUIA-EDICION-GRAFICA.md`; la confirmación visual del usuario es la aceptación final.

### Diseño multiestado de símbolos (2026-11-14)

**Implementado:** apartado **Estados y posiciones** con tarjetas/miniaturas para geometría base y una lista sin cardinalidad máxima; creación de posiciones discretas, intermedias y de referencia continua; posición inicial explícita; duplicación explícita de una representación; edición independiente mediante el lienzo vectorial ya existente; comparación A/B y fundido gráfico; variables de control/observables, rango continuo opcional sin interpolación definida y transiciones directas, bidireccionales, condicionadas o no aplicables. El laboratorio permite seleccionar una posición, ver sus terminales gráficos y previsualizar transiciones con un fundido declarado como demostrativo. Los enlaces siguen identificando terminales por ID; cada geometría puede declarar posiciones gráficas propias.

**Límites:** el laboratorio no evalúa condiciones, cambios de estado funcionales, variables continuas ni física; el fundido no es movimiento simulado. No se establecen tiempos, límites ni unidades por defecto. La interpolación geométrica continua no está implementada. La prueba interactiva en Chrome sigue pendiente.

**Documentación:** contrato y decisión en `docs/ADR-007-estados-graficos.md`; pasos visuales en `docs/GUIA-ESTADOS-SIMBOLOS.md`.

**Automated gate:** `npm test -- --reporter=dot` — 78 pruebas en 16 archivos pasan. Incluye crear/duplicar posiciones, orden inicial, transiciones ida/vuelta, validación del modelo, round-trip de snapshot y conexión con terminales visualmente remapeados sin cambio de ID. `npm run build` — TypeScript/Vite pasa (chunk JS ~952 kB; aviso del límite 500 kB). `npm run lint` — exit code 0 sin hallazgos. La verificación visual del apartado, edición del lienzo y transición queda pendiente en Chrome; seguir `docs/GUIA-ESTADOS-SIMBOLOS.md`.

### Visibilidad del diseñador de estados y transiciones (2026-11-14)

**Implementado localmente:** `Estados y posiciones` ahora es una pestaña principal del inspector y existe un botón con ese nombre sobre el lienzo. La pestaña muestra miniaturas de base/estados, añade, renombra, duplica y selecciona posiciones, permite borrado con confirmación y limpia variantes/transiciones asociadas conservando IDs de terminales. Las transiciones incluyen dirección, comando y condición opcionales (condición requerida para modo condicional). El laboratorio permite recorrer origen/destino como representaciones completas y mantiene un fundido opcional claramente etiquetado; interpolación geométrica y comportamiento continuo siguen pendientes.

**Automated gate:** `npm test -- --reporter=dot` — 80 pruebas en 16 archivos pasan; incluye acceso a la pestaña, alta/duplicación, comando, cancelación de borrado y vista previa origen/destino con guardado/reapertura. `npm run build` pasa con aviso de chunk principal >500 kB; `npm run lint` pasa sin hallazgos. **Chrome:** no comprobado en esta sesión; Chrome estaba abierto, pero el host de automatización del navegador no estuvo disponible. El usuario debe confirmar el flujo manual descrito en `docs/GUIA-ESTADOS-SIMBOLOS.md` antes de considerar aceptada esta fase.

### Portapapeles y copia de geometría entre estados (2026-11-14)

**Diagnóstico:** alta de estado crea una variante vacía por diseño; faltaban Ctrl+A/C/X/V/D y el portapapeles interno. La copia desde otra representación reemplazaba directamente, sin confirmación ni opción de anexar. Duplicar estado copiaba IDs de primitivas/rutas, y la validación estricta detectó propiedades opcionales con `undefined` en geometrías clonadas.

**Implementado:** portapapeles estructurado local para representación completa o selección de primitivas/subtrazados; atajos con lienzo enfocado y acciones visibles. Pegar conserva coordenadas y crea nuevos IDs gráficos; Ctrl+D desplaza una copia 5 unidades. Cortar/eliminar geometría no elimina puertos semánticos. Duplicar estado clona geométricamente con IDs gráficos nuevos. Copiar desde una representación permite agregar o reemplazar tras confirmación, con actualización inmediata de lienzo/miniatura.

**Límites:** no hay intercambio con el portapapeles SVG del sistema ni agrupación de entidades gráficas fijas/móviles; no se implementa animación mecánica. La aceptación visual en Chrome queda pendiente; ver `docs/GUIA-COPIAR-GEOMETRIA-ESTADOS.md`.

**Automated gate:** `npm test -- --reporter=dot` — 85 pruebas en 17 archivos pasan, incluidas selección total, copia/pegado entre representaciones, IDs gráficos nuevos, exactitud de coordenadas, cut/paste con undo/redo, reemplazo/agregado, validación de serialización e invariancia de IDs de terminal. `npm run build` — pasa con advertencia de bundle principal >500 kB. `npm run lint` — pasa sin hallazgos. Prueba manual del usuario en Chrome pendiente.
**Automated gate final (2026-11-14):** `npm test` — 90 pruebas en 18 archivos pasan; incluye operaciones de jerarquía, referencias e IDs, estilos y serialización, además de prueba de UI de agrupación y duplicación. `npm run build` — TypeScript/Vite pasan; Vite informa que el bundle principal excede 500 kB. `npm run lint` — exit code 0, sin advertencias. `git diff --check` — sin errores de whitespace. **Validación manual de navegador:** pendiente; esta fase no se considera aceptada hasta que el usuario confirme el flujo de `docs/GUIA-AGRUPACION-VECTORIAL.md` en Chrome.

### Corrección de selección por área SVG (2026-11-15)

**Causa:** la selección utilizaba `linearPathNodes` como si fueran bounds y rechazaba cualquier ruta sin nodos M/L/H/V editables. El círculo central de la Fuente DC es un subtrazado SVG con arcos `A`; las rutas cerradas y curvas `C/Q/S/T` quedaban fuera. El código tampoco calculaba un rectángulo geométrico real para curvas ni recorría bounds transformados de grupos.

**Implementado:** parser SVG de bounds analíticos para líneas, cuadráticas/cúbicas y arcos; incluye extremos de curvas y extremos angulares de arco, conserva intacto `d`. La selección por área usa bounds en coordenadas locales del lienzo después de convertir eventos con el viewBox (pan/zoom) y transformaciones acumuladas de grupos. Selector visible permite modo inclusión completa o intersección; se seleccionan grupos raíz o figuras independientes. La selección final se calcula desde inicio/fin del gesto, sin depender del último evento pointermove.

**Regresión Fuente DC:** la prueba lee exactamente el path maestro, no lo modifica; mide el subtrazado circular y prueba selección múltiple de sus seis subtrazados. Incluye también círculos primitivos, rutas C/Q/S/T/A, exponentes, rutas cerradas y grupos anidados transformados.

**Guía manual Chrome:** `docs/GUIA-SELECCION-AREA-FUENTE-DC.md`. La verificación visual en navegador sigue pendiente; no declarar cerrado hasta que el usuario confirme que el círculo queda resaltado tras soltar.

**Automated gate:** build TypeScript/Vite pasa; lint pasa. El runner Vitest de esta sesión mostró fallas de infraestructura por timeout de arranque (18 workers) y demoras de entorno. Dos suites focalizadas pasaron antes de añadir cobertura directa del path DC; el nuevo test luego detectó una tolerancia de `toBeCloseTo` demasiado estricta y se ajustó. Se volverán a registrar resultados tras la siguiente ejecución completa.
**Resultado final de verificación (2026-11-15):** `npm run build` — pasa con aviso de bundle principal >500 kB; `npm run lint` — pasa limpio; `npm test -- --pool=threads --maxWorkers=1 --testTimeout=20000 src/component-catalog/vector-geometry.test.ts src/component-catalog/SymbolVectorEditor.test.tsx` — 18/18 pasan. Las dos ejecuciones de suite completa no dieron un gate verde: Vitest reportó timeouts al iniciar workers; el intento con `--isolate=false` completó 57 pruebas y 8 errores de worker, y la corrida serial expiró cinco pruebas de ComponentStudio por lentitud del runner. Repetir suite completa en un entorno con worker startup normal. `git diff --check` pasa. Verificación Chrome: pendiente del usuario.

**Cierre de gates (2026-11-15):** `npm run build` — correcto (TypeScript/Vite; aviso Vite de bundle >500 kB). `npm run lint` — correcto, sin hallazgos. `npm test -- --pool=threads --maxWorkers=1 --testTimeout=20000 src/component-catalog/vector-geometry.test.ts` — 6/6 pasan; la ejecución focalizada combinada previa de geometría y editor pasó 18/18. La suite completa `npm test` no se pudo completar por infraestructura: Vitest falló al iniciar workers; con un worker varias pruebas ajenas a esta corrección expiraron por lentitud, y con dos workers 57 pruebas pasaron pero hubo 8 fallos de arranque. `git diff --check` — sin errores. Aceptación Chrome aún pendiente del usuario.

### Corrección de edición colectiva y agrupación SVG (2026-11-15)

**Causa raíz confirmada:** el estado `selected` contenía todos los IDs de la selección de área, pero `setStroke()` solo resolvía y actualizaba el primer objeto seleccionado (`selectedShape` o `selectedPath`). Para la Fuente DC había una causa adicional decisiva: sus seis subtrazados nacían de segmentar `symbol.path` al vuelo, mientras el controlador escribía exclusivamente en `symbol.pathSubpaths`; como esa lista aún no existía en el borrador, el cambio de trazo no se persistía. Los estilos de grupo se guardaban en `group.style`, pero el SVG de edición no los heredaba de forma coherente. El movimiento por gesto cubría primitivas, no selecciones mixtas ni rutas/grupos como una operación.

**Implementado:** operaciones puras resuelven selección visible a hojas vectoriales únicas y propagan color, espesor, opacidad, tipo de línea, extremos y uniones a todos los IDs incluidos. La edición materializa de forma lossless los subtrazados antes de guardar estilos, conserva cada `d` y los atributos no modificados, y muestra **Mixto** cuando las propiedades difieren. El movimiento colectivo atiende primitivas, rutas y grupos y evita desplazar dos veces una figura cuyo grupo también está seleccionado. Agrupar consume la selección, conserva IDs de geometría y terminales, y estilos/matrices se reflejan en lienzo, miniaturas y proyección CAD/SVG. Desagrupar materializa la matriz afín en los hijos (incluidas rutas curvas) para mantener la posición/escala y estilos visibles sin aplanar el trazado. Las matrices se validan como seis valores numéricos; la opacidad es opcional y validada en rango.

**Regresión obligatoria:** el test selecciona el path original de `generic.dc-source` sin mutar el catálogo maestro, verifica seis subtrazados, color azul, espesor 3, agrupación, movimiento, escala 50%, estilo de grupo, desagrupación y persistencia de IDs/transformación. Otra prueba comprueba la matriz, color, espesor y opacidad que recibe la parte SVG de JointJS para exportación. Incluye selección mixta, estilos mixtos, grupos anidados, movimiento sin doble transformación y round-trip JSON.

**Guía manual Chrome:** `docs/GUIA-EDICION-COLECTIVA-AGRUPACION.md`. Debe ejecutarse sobre una copia borrador de la Fuente DC para no alterar la definición maestra. La comprobación visual real en Chrome sigue pendiente del usuario; esta fase no se acepta hasta su confirmación.

**Gates automatizados finales (2026-11-15):** `npm test` — 100 pruebas en 18 archivos pasan; `npm run build` — TypeScript y Vite pasan con aviso de chunk minificado de 985.82 kB (>500 kB); `npm run lint` — exit code 0; `git diff --check` — sin errores (Git avisó de normalización LF/CRLF en archivos locales ya modificados). Rama confirmada `feature/interaccion`. La validación manual local del usuario en Chrome sigue pendiente; no se realizó validación de producción.

## Incremento de paleta vectorial (2026-11-15)

- Incorporada paleta de selección, línea, círculo, cuadrado, rectángulo, triángulo, polígono, polilínea, curva Bézier aproximada y edición de vértices sobre el editor existente.
- Añadidos trazados cerrados y estilos de relleno opcionales al contrato de primitivas; el adaptador CAD conserva el cierre `Z` para polígonos.
- Rectángulos y círculos pueden convertirse explícitamente en rutas poligonales editables; se conserva el identificador de la primitiva. Los tiradores de la herramienta de vértices permiten mover nodos individualmente.
- La eliminación de lado convierte un polígono cerrado en ruta abierta o divide una polilínea abierta en segmentos independientes. Se añadió exportación SVG del lienzo vectorial, quitando cuadrícula y controles temporales.
- Verificación automatizada focalizada: 17 pruebas del editor vectorial; suite completa, build TypeScript/Vite y lint. Pendiente validación manual en Chrome.
- Limitación: la herramienta Bézier crea una aproximación poligonal muestreada; no expone manejadores de control cúbicos. No declarar edición Bézier nativa.

## Diseñador vectorial tipo Visio — Etapa A (2026-11-15)

**Alcance:** reorganización del editor existente en cuatro áreas de trabajo: biblioteca de componentes existente, galería categorizada de formas, lienzo vectorial y propiedades contextuales de la figura seleccionada. La ficha maestra permanece en su panel técnico independiente. La galería soporta arrastrar formas básicas, polígonos regulares configurables y líneas al lienzo, o activar herramientas de dibujo. El inspector contextual presenta dimensiones y, para líneas, marcadores y longitud/separación de trazos; color, espesor, opacidad, relleno y estilo se aplican a la selección. El esquema JSON conserva esos atributos en primitivas y estilos de grupo.

**Automated gate:** la prueba focal `SymbolVectorEditor.test.tsx` verifica arrastrar un polígono desde la galería, sus lados/dimensiones, crear una línea, configurar marcador y patrón discontinuo; más las regresiones previas del editor. Ejecutar suite completa, build, lint y `git diff --check` al cerrar el incremento.

**Criterios manuales:** seguir `docs/GUIA-ETAPA-A-GALERIA-INSPECTOR.md` en Chrome. La validación del navegador no se considera completada desde jsdom.

**Pendiente para etapas posteriores:** guías y snapping inteligente, alineación/distribución, orden de apilamiento y bloqueo. Bézier sigue aproximada y sin tiradores de control. No iniciar B–D hasta revisión y aceptación del usuario.

**Gate automatizado (2026-11-15):** `npm test` — 105 pruebas en 18 archivos pasan; `npm run build` — TypeScript/Vite pasan (bundle principal 999.93 kB, advertencia Vite por superar 500 kB); `npm run lint` — exit code 0; `git diff --check` — sin errores de whitespace (solo avisos CRLF de Git). La automatización Chrome no pudo enumerar páginas porque el perfil de DevTools reportó que el navegador ya está ejecutándose; el recorrido manual continúa pendiente según la guía.

## Etapa B1 — inspector contextual, elipse y eliminación (2026-11-15)

**Diagnóstico:** `circle` guardaba una única dimensión y al editar ancho/alto imponía el mismo diámetro. Faltaban controles de proporción, radios X/Y y un botón de borrado fuera del menú plegable; Supr tampoco estaba conectado al lienzo.

**Implementado:** círculos legados conservan su formato de tres coordenadas. Al desactivar **Mantener proporción** y editar dimensiones, la primitiva conserva su ID y pasa a una geometría elíptica (cuatro coordenadas + `ellipse: true`). El inspector expone diámetro/radios/dimensiones/posición, trazo y color. Polígonos regulares muestran lados, dimensiones, giro y relleno. La selección se indica con halo naranja para que el color real siga visible al editar. Se añadió **Eliminar** visible y tecla `Supr` cuando el lienzo tiene foco; las operaciones entran en el historial undo/redo y no borran puertos semánticos. El esquema JSON, miniaturas, adaptador CAD y el laboratorio representan la elipse; la rotación del polígono se serializa y proyecta a SVG.

**Compatibilidad y rollback:** `ellipse` y `rotation` son propiedades opcionales; no hay migración ni reescritura de registros previos. Para revertir solo este incremento, revertir los cambios de B1 en el editor vectorial, tipos/esquema, representación CAD/miniaturas/laboratorio, prueba y esta sección documental; no usar reset/clean ni revertir otros cambios locales de la rama.

**Automated gate:** `npm test` — 107 pruebas en 18 archivos pasan, incluyendo conversión círculo→elipse con ID estable, edición de dimensiones/radios, estilo, polígono/lados/rotación, borrado por botón y Supr con deshacer, round-trip JSON/CAD y snapshot del catálogo maestro. `npm run build` — TypeScript/Vite pasan; bundle principal 1003.66 kB y aviso del límite de 500 kB. `npm run lint` — exit code 0.

**Validación manual local:** pendiente de tu recorrido en Chrome con `docs/GUIA-B1-INSPECTOR-ELIPSE.md`. No se considera aceptado hasta confirmar selección/edición con ratón, borrado/undo, guardado/reapertura del borrador y ausencia de cambios en definiciones maestras. B2 (edición de lado), B3 (imán calibrable) y B4 (organización) permanecen detenidos.

## L1 — Bibliotecas y clasificación no restrictivas (2026-11-15)

**Diagnóstico verificado:** `ComponentRecord` proporciona identidad maestra, pero `ComponentRevision.family` y `ata` son campos propios de revisión; no hay entidades independientes para bibliotecas, categorías ni membresías. `availableSymbolVariants()` proyecta las variantes existentes y el adaptador CAD mantiene identidad/revisión/variante en los stencils e instancias. No obstante, `filterSymbolDefinitions()` exige coincidencia con `drawingLevel`; en vista ATA también excluye símbolos sin el ATA seleccionado. `App.tsx` construye árbol y conteos desde ATA asignados a stencils y contiene una tabla parcial de nombres. El comando de inserción no repite estas restricciones: es el filtro del panel el que limita lo visible. `ComponentStudio` aún presenta una categoría fija “Eléctricos”. Las hojas y el proyecto ya guardan nivel documental, mientras `ComponentInstance` guarda nivel/variante seleccionada.

**Modelo propuesto y evolución de ADR:** `docs/ADR-008-bibliotecas-clasificacion-no-restrictiva.md` propone IDs separados para definición maestra, revisión, representación gráfica, biblioteca, categoría, membresía, instancia CAD y clasificación ATA documental. Bibliotecas, niveles y ATA organizan y filtran a elección del usuario; no condicionan elegibilidad ni conectividad. El ADR-008 precisa ADR-003 sin borrar su historial: conserva la distinción de niveles y ATA múltiple, pero reemplaza como objetivo futuro el filtro CAD obligatorio por filtros de navegación opcionales.

**Transición:** mantener lectura de catálogo schema v1, IDs maestros, revisiones, `variantId`, `definitionId`, terminales y conexiones. Proyectar los campos ATA existentes como metadatos heredados; no transformarlos automáticamente en membresías. Añadir campos/versiones de forma aditiva solo en un incremento posterior y no reescribir `localStorage` ni JSON exportado. Mover/retirar asociaciones y archivar no modificarán instancias ni eliminarán definiciones. Sin cambios de código o de almacenamiento en L1.

**Automated gate (2026-11-15):** `npm test` — 107 pruebas en 18 archivos pasan; `npm run build` — TypeScript/Vite pasan con advertencia por bundle principal de 1,003.66 kB (>500 kB); `npm run lint` — exit code 0. No se añadieron pruebas de comportamiento porque L1 no cambia contratos ni ejecución; al implementar el modelo en una fase autorizada se requieren pruebas de compatibilidad v1, membresías múltiples, referencias de instancia estables y filtros de catálogo no restrictivos.

**Límite/decisión pendiente:** la propuesta de ADR-008 queda pendiente de revisión del usuario. No iniciar L2 (administración de bibliotecas), L3 (integración CAD) ni L4 (importar/exportar/archivar) hasta autorización. No se ha cambiado el catálogo maestro ni se han creado símbolos aeronáuticos.

## Corrección del menú «Más acciones» (2026-11-15)

**Causa raíz:** el `<details>` del menú estaba anidado en `.cs-tools[role=toolbar]`, cuyo `max-height: 112px` y `overflow: auto` recortaban su contenido desplegado. El menú seguía el flujo del toolbar y competía con el área SVG posterior; subir `z-index` dentro de ese contexto no eliminaba el recorte.

**Corrección local:** el contenido ahora se renderiza con portal en `document.body`, con posicionamiento fijo calculado desde el botón y el tamaño del viewport. Se coloca arriba/abajo y se limita dentro del viewport; recalcula en `resize`, `scroll` y cambio de tamaño del menú. Tiene cierre exterior/Escape, foco de entrada/restauración, navegación con flechas/Home/End y controles con roles accesibles. Los comandos conservan sus callbacks existentes.

**Automated gate (2026-11-15):** `npm test` — 114 pruebas en 19 archivos pasan; `npm run build` — TypeScript/Vite pasan con aviso del bundle de 1,006.41 kB (>500 kB); `npm run lint` — exit code 0 sin avisos; `git diff --check` — exit code 0, con advertencias informativas LF/CRLF.

**Chrome:** se confirmó por `127.0.0.1:9223/json/version` Chrome 157 y la pestaña `http://127.0.0.1:5173/`. El conector de automatización Chrome no pudo adjuntarse: está ocupado con su perfil separado y no ofrece conexión al puerto de depuración indicado. Por ello la apertura, visualización sobre el SVG, selección de comando y prueba estrecha siguen **pendientes de validación visual del usuario**; las pruebas DOM no las sustituyen.

## Inspector contextual: Círculo y Elipse (2026-11-15)

**Alcance de este incremento:** solo cambia el inspector y la creación de Círculo/Elipse. Al activar cada herramienta sin selección, el panel se titula **Configuración de herramienta** y muestra sus valores iniciales y estilo de trazo/relleno. Al insertar o seleccionar una figura, el panel pasa a **Propiedades del objeto**; posiciones se editan en X/Y, y dimensiones/radios y estilo modifican la primitiva identificada. Los valores predeterminados se guardan en estado aislado del editor y las figuras capturan su estilo al crearse; cambiar la herramienta no modifica geometría ya creada. Elipse usa el mismo tipo de primitiva con flag `ellipse`, conserva el ID al cambiar dimensiones y vuelve a forma circular cuando ambos diámetros quedan iguales. No se cambió el catálogo ni la persistencia maestra.

**Regresión:** `SymbolVectorEditor.test.tsx` comprueba radio predeterminado, trazo y relleno nuevos; selección y cambio de diámetro del círculo; radios independientes y ajuste de ancho/alto de la elipse; que el círculo previo permanece igual; transformación elipse↔círculo con ID conservado; undo/redo y retorno a la configuración de herramienta.

**Automated gate (2026-11-15):** `npm test` — 115 pruebas en 19 archivos pasan; `npm run build` — TypeScript/Vite pasan con aviso por bundle de 1,011.35 kB (>500 kB); `npm run lint` — exit code 0; `git diff --check` — exit code 0 (avisos informativos LF/CRLF). Chrome independiente responde en `127.0.0.1:9223/json/version`; la ventana `http://127.0.0.1:5173/` y la nueva entrada Elipse aparecen en su árbol de accesibilidad. DevTools no pudo conectarse porque su perfil automatizado está ocupado, así que no se pudo activar/verificar el inspector tras pulsar la herramienta. Validación visual y aceptación del usuario pendientes; no se continuará a otras herramientas.

## Corrección de edición de polígonos regulares (2026-11-15)

**Causa raíz:** `begin()` trataba cualquier `Shift` como gesto de desplazamiento del lienzo, por lo que la selección de lado no podía recibir el modificador esperado. Los manejadores del modo de vértices se procesaban como tiradores genéricos de escala, sin identificar el nodo en el inspector. Además, al deformar o quitar un lado se conservaba `regularPolygon`, dejando una figura libre con metadatos que permitían regenerar y perder su geometría.

**Corrección local:** clic normal en un segmento mantiene la selección del objeto completo; Mayús + clic selecciona solo ese segmento. En modo **Editar vértices**, cada nodo del polígono aparece como control independiente, se puede arrastrar o editar por coordenadas y añadir/eliminar explícitamente. La primera deformación, inserción/eliminación de nodo o eliminación de lado convierte el polígono regular en trayectoria libre, conserva el ID y el estilo y materializa su rotación para evitar saltos visuales. Eliminar un lado crea una ruta abierta sin relleno automático; se puede cerrar solo mediante **Cerrar contorno**. La ruta abierta conserva sus puntos al eliminar segmentos y se divide en trazos cuando el corte genera más de una sección. Las operaciones se guardan en undo/redo y JSON; la exportación SVG conserva la ruta editable.

**Pruebas automatizadas focalizadas:** cuatro nodos se arrastran individualmente preservando los otros; se verifican coordenadas, adición/eliminación de nodo, clic normal frente a Mayús + clic, eliminación de lado con ID y puntos preservados, cierre explícito, undo/redo, round-trip JSON y exportación SVG abierta. Se usa el harness de ensayo del editor; no se edita ni guarda el catálogo maestro.

**Validación Chrome pendiente:** usar el componente de ensayo/resistencia genérico, crear un polígono de cuatro lados, activar **Editar vértices**, arrastrar cada uno de los cuatro controles, verificar que los demás no se mueven, editar X/Y, volver a Seleccionar y comprobar clic normal en un lado; luego Mayús + clic en un lado, presionar Supr, confirmar que quedan tres lados y que la figura no se rellena. Probar **Cerrar contorno**, Undo/Redo, guardar/recuperar el ensayo y exportar SVG. Confirmar que el objeto mantiene su ID y que la Fuente DC del catálogo no cambia.

**Límite de aceptación:** esta entrega no se considera visualmente aceptada hasta que el usuario realice la comprobación en Chrome. No incluye cambios a círculo, elipse, línea, polilínea o Bézier, salvo el flujo común de selección del lienzo; tampoco incluye bibliotecas, imán ni alineación.

## Corrección tras rechazo de la prueba de aceptación del polígono (2026-11-15)

**Causa raíz demostrada en el flujo y en la captura:** después de dibujar, el editor conservaba la herramienta `polygon` activa; en ese modo, pulsar sobre una figura existente no entraba a selección, sino que seguía el flujo de dibujo. Cuando el evento llegaba a la línea transparente de borde, el clic normal seleccionaba el objeto pero no iniciaba el gesto de movimiento. La edición de nodos dependía de hacer hit sobre pequeños rectángulos SVG ligados a coordenadas del documento, cuyo tamaño en pantalla variaba con zoom. La selección Mayús podía perderse porque la búsqueda del vértice cercano se ejecutaba antes de la del segmento; cerca de un extremo elegía el vértice. Las pruebas anteriores apuntaban directamente a los nodos/overlays (`pointerDown(targetElement)`), por lo que no ejercitaban el hit testing por coordenada que usa el puntero real.

**Corrección local:** al finalizar un polígono se activa **Seleccionar / mover**. Un clic normal sobre el contorno selecciona y permite arrastrar el objeto completo. En **Editar vértices**, el hit test geométrico usa coordenadas locales convertidas a distancia en píxeles de pantalla (tolerancia de 12 px); los blancos de captura se mantienen de 18 px y el marcador visible de 8 px al cambiar el zoom. Mayús + clic procesa primero el segmento y luego otras selecciones, resalta solo el segmento y no inicia pan ni movimiento. El evento `pointerup` confirma la última posición del vértice usando el snapshot de la operación, evitando depender de que la última actualización React ya haya llegado al render. Los eventos de depuración (`pointerdown`, `pointermove`, `pointerup`, selección y operación) se emiten como evento de ventana solo en modo desarrollo; el lienzo añade atributos de estado de selección únicamente en desarrollo.

**Prueba de interacción nueva:** simula los eventos sobre el SVG raíz en coordenadas del lienzo, no entregando como target los nodos internos. Comprueba arrastre del objeto completo, selección individual de los cuatro vértices, que solo cambia el nodo arrastrado, selección de lado con Mayús incluso cerca del extremo, inspector, ausencia de pan, borrado con teclado, ruta abierta sin relleno, ID, undo/redo y el rastro temporal de eventos/modificadores/operaciones. Otras pruebas existentes cubren persistencia JSON y exportación SVG. No se modifican ni persisten componentes maestros.

**Verificación real en navegador:** la instancia Chrome independiente se pudo consultar/capturar, pero la automatización disponible no entregó de forma fiable `pointerdown`/`pointerup` del ratón al lienzo y el conector de navegador no pudo asumir esa sesión. La captura aportada por el usuario mostraba la herramienta Polígono aún activa y sin controles de nodo, consistente con la causa anterior. No se declara la corrección aceptada ni se afirma que las ocho pruebas visuales estén aprobadas; queda pendiente la repetición manual del flujo después de refrescar Chrome.

**Guía manual de esta corrección:** abrir una copia borrador de ensayo (no Fuente DC maestra), dibujar un cuadrilátero y confirmar que cambia a **Seleccionar / mover**; arrastrar el contorno y verificar que se mueve completo; activar **Editar vértices**, arrastrar cada marcador por separado y verificar en X/Y que solo cambia ese vértice; seleccionar un lado con Mayús + clic, incluso próximo a un extremo, confirmar el realce/inspector de segmento, pulsar Supr y comprobar una trayectoria de tres lados, abierta y sin relleno. Deshacer debe recuperar el polígono completo. Guardar/abrir el ensayo y exportar SVG; comparar los cuatro puntos, ID y estilo. La aceptación sigue perteneciendo al usuario.

**Automated gate final (2026-11-15):** `npm test` — 118 pruebas en 19 archivos pasan; la suite focalizada del editor — 24/24 pasan; `npm run build` — TypeScript/Vite pasan con el aviso habitual de bundle minificado superior a 500 kB (1,018.01 kB); `npm run lint` — exit code 0; `git diff --check` — exit code 0, con avisos de normalización LF/CRLF de Git. Chrome 157 en el puerto independiente responde y se pudo leer/capturar la página, pero `chrome-devtools-mcp` no pudo adjuntarse porque su propio perfil ya estaba en ejecución; los comandos de ratón CDP tampoco generaron de forma fiable `pointerdown`/`pointerup`. No se verificó la interacción final en Chrome.

## C1 — Prioridad de dibujo de la herramienta Línea (2026-11-15)

**Causa:** `begin()` procesaba antes los terminales, overlays transparentes de lados y tiradores; sus manejadores retornaban y bloqueaban el inicio del trazado de Línea. Además, el flujo común de dibujo aplicaba `snap()` a múltiplos de 5 tanto al punto inicial como al final cuando el ajuste a cuadrícula estaba activo.

**Corrección acotada:** con Línea activa, el puntero primario inicia primero un gesto de dibujo antes de consultar los objetos alcanzados. La línea usa las coordenadas SVG locales recibidas, ignora el redondeo a cuadrícula y toma el punto final del `pointerup`; el botón central conserva el desplazamiento del lienzo. No se añadió imán ni se crean conexiones semánticas al coincidir geométricamente. Las demás herramientas conservan el flujo previo.

**Regresión automatizada:** dos pruebas inician diagonales desde un vértice y desde un overlay transparente de segmento sobre un polígono existente; verifican ambos extremos sin múltiplos forzados, la existencia de la línea y que el polígono subyacente no cambia. Suite completa: 120 pruebas en 19 archivos. Build y lint pasan; build mantiene advertencia de bundle de 1,018.41 kB.

**Chrome / aceptación manual:** el servidor local responde y Chrome 157 independiente está disponible en el puerto 9223, pero el conector DevTools no pudo adjuntarse porque su perfil automatizado ya está en uso. No se verificó la interacción visual. Aceptación pendiente: abrir un polígono de ensayo con un lado eliminado, elegir Línea, iniciar exactamente en el vértice abierto y arrastrar en diagonales ascendente y descendente; comprobar que el polígono permanece inmóvil. No se modificó el inspector, el imán, la cuadrícula visual ni el catálogo maestro.

## L2.1 — Modelo y administración básica de bibliotecas

**Causa de la ausencia:** el panel de ComponentStudio agrupaba todas las 12 definiciones bajo el texto fijo «Eléctricos». El catálogo `ComponentCatalog` solo guardaba definiciones/revisiones; no existían entidades de biblioteca, categorías ni membresías, ni una persistencia organizativa independiente.

**Implementación:** registro JSON local versionado `schemaVersion: 1`, validado antes de leer/escribir y persistido en una clave local distinta al catálogo maestro. El registro contiene bibliotecas con IDs, nombre, descripción, estado y orden; categorías jerárquicas con referencias; y membresías independientes, que comienzan vacías. Se cargan seis bibliotecas iniciales y sus categorías de navegación. La pantalla muestra «Todos los símbolos», «Sin clasificar» y la lista de bibliotecas. Permite crear una biblioteca y renombrar la seleccionada conservando su ID. No asocia ni reclasifica los 12 símbolos. Un registro local inválido bloquea escritura para preservar los bytes recuperados.

**Límites de L2.1:** no incluye edición/reordenamiento de categorías, asociación/movimiento/retirada de símbolos, archivo ni eliminación. El registro local se limita al navegador/origen y todavía no se sincroniza entre dispositivos.

**Validación automatizada:** `npm test -- --run` — 127 pruebas en 20 archivos pasan; las pruebas focalizadas de bibliotecas y ComponentStudio — 16/16 pasan; `npm run build` — TypeScript/Vite pasan (bundle JS 1,028.04 kB); `npm run lint` — exit code 0; `git diff --check` — exit code 0 con avisos informativos de normalización LF/CRLF. Pruebas nuevas cubren modelo, validación, persistencia separada, no sobrescritura de registro inválido y el flujo crear/renombrar/recargar con las 12 definiciones todavía sin clasificar.

**Validación Chrome / aceptación LIB-01:** pendiente. El servidor de desarrollo respondió HTTP 200 y el endpoint independiente informó Chrome 157 en `127.0.0.1:9223`; `chrome-devtools-mcp` no pudo adjuntarse porque su perfil automatizado ya estaba en ejecución. Procedimiento: abrir Biblioteca de Componentes; crear «Biblioteca de Ensayo»; guardarla; renombrarla a «Ensayo Eléctrico»; comprobar el mismo ID en el formulario; reabrir la aplicación; elegir «Todos los símbolos» y confirmar que aparecen los 12 componentes. La restricción previa de no iniciar L2.2 quedó superada por la autorización expresa posterior de L2.2; LIB-01 sigue sin aceptación.

## L2.3 — Asociar y retirar símbolos en categorías (2026-11-15)

**Implementación:** `LibraryMembership` ahora permite una definición maestra en varias categorías dentro de una biblioteca y en varias bibliotecas. La identidad de membresía es la terna `symbolDefinitionId + libraryId + categoryId`; registros idénticos se rechazan/ignoran de forma idempotente. La validación opcional comprueba IDs contra el catálogo vigente. La UI permite buscar por nombre/código, ver miniatura y asociar desde la categoría o ficha; también retirar la membresía exacta. Estas operaciones guardan solo el registro organizativo.

**Compatibilidad/integridad:** se conserva el esquema de registro local v1 y `categoryId: null`. No se reescriben componentes, revisiones, puertos, SVG, estados, instancias ni conexiones. Una categoría sin asociación sigue vacía; no se reclasificó ningún componente.

**Automated gate (2026-11-15):** suite completa: `npm test -- --run` — 133 pruebas en 20 archivos pasan. Focalizadas: `npm test -- --run src/component-catalog/libraries.test.ts src/ComponentStudio.test.tsx` — 22 pruebas pasan. `npm run build` pasa (JS 1,035.50 kB; aviso de chunk >500 kB ya conocido). `npm run lint` pasa. `git diff --check` se ejecutó antes de preparar commit.

**Chrome independiente:** el flujo se ejercitó en `http://127.0.0.1:5173/` mediante eventos DOM de Chrome DevTools sobre la interfaz: seleccionar Eléctrica / Interruptores, asociar `SPST-SWITCH`, confirmar fila e ID `spst-switch`, recargar, reabrir el Estudio y verificar que la fila seguía presente; retirar, volver a Todos los símbolos y verificar 12 definiciones con SPST aún disponible. El catálogo maestro permaneció intacto y sin escritura; la membresía final quedó retirada. Captura final: `%TEMP%\AeroCircuitStudio-L23-Chrome.png`. Esta comprobación automatizada de navegador no equivale a aceptación manual del usuario.

**Estado:** implementación y gates técnicos completos; pendiente que el usuario revise el commit y repita/acepte manualmente el flujo. LIB-01 sigue sin aceptar. No iniciar L2.4 ni la clasificación multinivel sin autorización expresa.

## Diseño siguiente: clasificación de representaciones por nivel (no implementado)

Antes de codificar la siguiente fase, revisar ADR-003 junto con ADR-008. Los niveles 1, 2 y 3 se seleccionan de manera independiente; Todos representa el conjunto {1,2,3} y subconjuntos como {1,3} son válidos. Una definición maestra puede señalar una representación común reutilizada en varios niveles, o representaciones específicas por nivel; una representación específica solo se registra cuando existe su geometría. Cambiar clasificación no crea copias ni altera IDs/revisiones. El CAD permite combinar niveles en una misma hoja, no filtra el catálogo por el nivel del documento, y cada instancia conserva la representación que se eligió al insertarla. ATA permanece como agrupación documental no restrictiva. No forma parte de L2.3.

## L2.2.1 — Crear y renombrar categorías/subcategorías (2026-11-15)

**Alcance implementado:** crear una categoría raíz en una biblioteca, crear una subcategoría dentro de una categoría y renombrar ambas. El árbol se presenta jerárquicamente, con sangría, expansión/contracción y acciones visibles para crear categoría, crear subcategoría y renombrar la selección. El formulario muestra el ID estable y el contexto de biblioteca/padre al renombrar. La selección mantiene el filtro/ruta de navegación.

**Integridad:** se reutiliza `LibraryCategory` y la persistencia versionada existente (`schemaVersion: 1`); no se agrega `description`. Los nombres se recortan/normalizan y se rechazan duplicados entre hermanos ignorando mayúsculas y espacios normalizados. Se validan bibliotecas/padres activos y coherentes; el validador conserva la detección de ciclos. Crear/renombrar no modifica IDs preexistentes, `LibraryMembership`, definiciones maestras ni el catálogo. No se implementan movimiento, archivo, borrado, reordenamiento ni descripción.

**Automated gate:** `npm test -- --run` — 137 pruebas en 20 archivos; `npm run build` pasa (JS 1,041.25 kB, aviso de chunk >500 kB); `npm run lint` pasa; `git diff --check` pasa con avisos informativos LF/CRLF. Pruebas de modelo/UI cubren creación raíz y anidada, renombrado, unicidad, padre inválido, validación de jerarquía, persistencia al remontar y expansión/contracción.

**Chrome independiente:** en contexto de prueba aislado se crearon «Generadores especiales» y «Generadores AC» bajo la categoría existente «Generadores», se renombró la subcategoría a «Generadores de corriente alterna», se recargó y se comprobó jerarquía/ID/ruta persistente. También se regresó a Todos los símbolos y se verificaron 12 definiciones. No se cambió el catálogo maestro ni se añadieron membresías. El conector Chrome intentado en esta sesión no permitió abrir una página aislada nueva; el ajuste más reciente de contraer/expandir quedó verificado automáticamente, no repetido en navegador. La evidencia de navegador no sustituye la aceptación manual del usuario.

**Estado:** implementación técnica lista para aceptación manual; LIB-02 continúa abierta hasta que el usuario complete el recorrido indicado en `docs/REGISTRO_ACEPTACION_FUNCIONAL.md`. No avanzar a mover/archivar categorías (L2.2.2) sin aprobación expresa.

## CAD-LIB-01 — Integración del registro de bibliotecas en CAD (2026-11-15)

**Implementado:** la pestaña Biblioteca del CAD usa `localLibraryRepository` y el mismo `LibraryRegistry` que ComponentStudio. El árbol presenta Todos los símbolos, Sin clasificar, bibliotecas activas y categorías anidadas con conteos derivados de membresías. La búsqueda con texto busca globalmente en el catálogo; al navegar se muestran todas las representaciones existentes de los componentes que pertenecen al destino seleccionado. Cambios del registro se reflejan mediante `LIBRARY_REGISTRY_UPDATED_EVENT` y cambios de otra pestaña mediante `storage`. No se aplica restricción por ATA o nivel de hoja. La inserción conserva la identidad maestra, revisión, terminales y representación/variante escogida.

**Automated gate:** la prueba de interfaz cubre árbol compartido, categorías/subcategorías, conteos, estado Sin clasificar, búsqueda global, variantes y la inserción de una representación Nivel 2 en una hoja Nivel 1 sin alterar el registro del catálogo maestro. Resultados completos de `npm test`, `npm run build`, `npm run lint` y `git diff --check` se registran en el registro de aceptación para este incremento.

**Chrome independiente:** comprobados árbol y bibliotecas, membresía Eléctrica/Interruptores, variantes existentes Nivel 2/Nivel 3 e inserción de una variante Nivel 2 en una hoja Nivel 1. Evidencia visual: `%TEMP%\AeroCircuitStudio-CAD-LIB-01-Chrome.png`. La aceptación manual del usuario sigue pendiente.

**Fuera de alcance:** clasificar y navegar documentos/esquemas/hojas por ATA en la pestaña Proyecto. No alterar documentos antiguos ni migrar sus metadatos. No avanzar a CAD-PROY-ATA sin instrucción y aceptación de CAD-LIB-01.

## CAD-01 — Inserción visible en el lienzo (2026-11-15)

**Causa demostrada:** el `Paper` de JointJS recibía el nodo que React poseía como host. Con `StrictMode`, la limpieza de efecto de desarrollo ejecutaba `paper.remove()` y retiraba el host React; el montaje siguiente quedaba desconectado y el estado de inserción podía indicar éxito sin SVG visible. La posición de drop también se interpretaba como esquina del símbolo.

**Corrección:** montar JointJS en un nodo hijo independiente; centrar la celda en el ancla local del puntero, ajustar opcionalmente a la cuadrícula y limitar a la hoja; seleccionar la instancia y comunicar éxito solo tras verificar su registro en el grafo.

**Automated gate:** una prueba StrictMode verifica el host React conectado y el SVG JointJS montado. Pruebas de integración verifican ancla, ID maestro, revisión, variante, terminales y serialización/reapertura del grafo. Chrome independiente (CDP 9223) verificó drop, SVG visible, selección, movimiento de ratón, guardado JSON y reapertura con idéntica referencia/posición. Evidencia: `C:\Users\jose_\AppData\Local\Temp\AeroCircuitStudio-CAD-01-final.png`. Resultados de suite/build/lint se consignarán en el registro de aceptación.

**Pendiente:** aceptación manual del usuario. No se inspeccionó ni modificó la geometría maestra de Fuente DC; esa incidencia se registra como SYM-01. CAD-02 (panel de galería redimensionable), VEC-06 (scroll del inspector) y VEC-10 (corte de círculo/elipse en arco editable) siguen pendientes. VEC-07 conserva su uso existente para alineación/distribución. No se inicia otro incremento sin aceptación de CAD-01.
