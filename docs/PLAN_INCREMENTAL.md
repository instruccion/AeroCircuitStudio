# Plan incremental y auditoría funcional de AeroCircuit Studio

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
