# Registro de aceptación funcional

Este registro separa estado de implementación, prueba automatizada y aceptación manual. Publicar código o pasar pruebas no equivale a aceptación del usuario. Las bibliotecas, ATA y niveles son organización documental; no determinan compatibilidad ni elegibilidad de conexión.

## Bibliotecas

### LIB-01 — Crear, renombrar y persistir bibliotecas

- **Descripción:** crear una biblioteca con nombre/descripción, renombrarla sin cambiar su ID y conservarla al reabrir la aplicación.
- **Estado:** rechazada por el usuario (0/5); revalidación del entorno confirma que L2.1 está visible en la instancia Chrome independiente actual. La aceptación del flujo completo sigue pendiente.
- **Archivos afectados:** `app/src/component-catalog/libraries.ts`, `app/src/component-catalog/libraries.test.ts`, `app/src/ComponentStudio.tsx`, `app/src/ComponentStudio.test.tsx`, `app/src/ComponentStudio.css`.
- **Commit relacionado:** `6d5b79d` (`feat(libraries): implement L2.1 independent library registry`).
- **Reproducción:** Biblioteca de Componentes → Nueva biblioteca → guardar «Biblioteca de Ensayo» → seleccionarla y renombrarla a «Ensayo Eléctrico» → cerrar y volver a abrir → comprobar mismo ID y presencia.
- **Resultado de pruebas:** 127 pruebas en 20 archivos pasan; 16 pruebas focalizadas de bibliotecas/ComponentStudio pasan; build, lint y `git diff --check` pasan. Persistencia local separada, validación de registro, creación/renombrado y recarga en componente probados automáticamente; Chrome y ciclo real de cierre/reapertura todavía no comprobados.
- **Fecha de aceptación:** no aceptada por el usuario.

#### Revalidación de ejecución local tras rechazo 0/5 (2026-11-15)

- **Causa observada:** no se encontró una versión antigua sirviendo la URL examinada. La captura de rechazo no permite reconstruir el DOM que existía en ese momento; por eso no se puede probar si fue una pestaña/captura obsoleta o una ruta de navegación distinta. No se atribuye a Service Worker ni a una compilación faltante.
- **Proyecto y Git:** `C:\wamp64\www\AeroCircuitStudio`; rama `feature/interaccion`; `HEAD` local y remoto `94722389b758b2b55382f8fa30164fcf6d235886`; worktree limpio antes de esta actualización documental. El único `package.json` del proyecto está en `app/`; Vite se configura en `app/vite.config.ts`.
- **Proceso 5173:** PID 37208, `node.exe`, Vite desde `C:\wamp64\www\AeroCircuitStudio\app\node_modules\vite\bin\vite.js`, escuchando en `127.0.0.1:5173`; su padre ejecuta `vite --host 127.0.0.1 --port 5173`.
- **Servidor duplicado:** PID 17888 es otra instancia Vite de la misma carpeta, escuchando en `127.0.0.1:5174`. Ambos procesos sirven el módulo L2.1. No se detuvo ninguno porque no se demostró que fuera incorrecto ni que causara la vista reportada.
- **Módulo servido:** `GET /` y `GET /src/ComponentStudio.tsx` respondieron HTTP 200; el módulo servido incluye «Nueva biblioteca», «Todos los símbolos» y «Sin clasificar». No hay Service Worker registrado en el Chrome consultado ni código de registro de Service Worker en la app. El HTML no contiene overlay de error Vite.
- **Comprobación visual:** la página de Chrome independiente en `http://127.0.0.1:5173/` fue inspeccionada por CDP. Su DOM contiene «Todos los símbolos», «Sin clasificar», Eléctrica, Electrónica, Lógica, Neumática, Hidráulica, Mecánica y «Nueva biblioteca». Captura de evidencia guardada en `C:\Users\jose_\AppData\Local\Temp\AeroCircuitStudio-L2.1-Chrome.png`.
- **Solución:** no hizo falta editar código, reiniciar Vite, borrar caché ni tocar `localStorage`; el servidor y la pestaña independiente actuales ya ejecutan L2.1. Si otra pestaña local todavía muestra la vista anterior, actualizar esa página y entrar en Biblioteca de Componentes; no borrar datos del sitio.
- **Estado de aceptación:** permanece rechazada hasta que el usuario confirme crear, renombrar conservando ID, cerrar/reabrir y encontrar los 12 componentes en Todos los símbolos.

### LIB-02 — Crear y reorganizar categorías y subcategorías

- **Descripción:** crear categorías y subcategorías, renombrarlas, navegar el árbol jerárquico y conservar IDs/asociaciones tras recargar. Mover y archivar categorías están expresamente fuera de L2.2.1.
- **Estado:** implementación L2.2.1 lista; pruebas automatizadas y Chrome aislado completados; aceptación manual del usuario pendiente.
- **Archivos afectados:** `app/src/component-catalog/libraries.ts`, `app/src/component-catalog/libraries.test.ts`, `app/src/ComponentStudio.tsx`, `app/src/ComponentStudio.test.tsx`, `app/src/ComponentStudio.css`, `docs/REGISTRO_ACEPTACION_FUNCIONAL.md`, `docs/PLAN_INCREMENTAL.md`.
- **Commit relacionado:** commit específico L2.2.1 de la entrega actual.
- **Reproducción:** seleccionar Eléctrica → ＋ Nueva categoría → crear «Generadores especiales»; seleccionar Generadores → ＋ Nueva subcategoría → crear «Generadores AC»; renombrarla a «Generadores de corriente alterna»; recargar y verificar jerarquía, IDs y asociaciones. Confirmar que no se creó una categoría raíz duplicada «Generadores».
- **Resultado de pruebas:** `npm test -- --run` — 137 pruebas en 20 archivos pasan; `npm run build` pasa con aviso de chunk JS de 1,041.25 kB (>500 kB); `npm run lint` pasa; `git diff --check` pasa con avisos informativos LF/CRLF. Las pruebas cubren creación, normalización de duplicados entre hermanos, padres inválidos, preservación de IDs/jerarquía/membresías, persistencia al remontar y expansión/contracción del árbol. Chrome aislado ejercitó creación, renombrado, recarga, ruta y regreso a Todos los símbolos (12 definiciones) antes del último ajuste de contraer/expandir; el conector Chrome de esta sesión no permitió abrir una página aislada nueva. No se modificó el catálogo maestro ni sus membresías. Aceptación visual manual final pendiente.
- **Fecha de aceptación:** no aceptada por el usuario.

**Límite de este incremento:** no incluye mover categorías a otro padre, archivar, borrar, reordenar ni editar descripciones. No cambia las membresías ni reclasifica símbolos existentes. El registro JSON conserva `schemaVersion: 1`; no se añadieron campos nuevos a `LibraryCategory`.

### LIB-07 — Navegar y filtrar por categoría/subcategoría

- **Descripción:** seleccionar una categoría, verla resaltada, consultar su ruta y filtrar símbolos por `LibraryMembership.categoryId`, sin reclasificar definiciones.
- **Estado:** ACEPTADA por el usuario — 4/4 pruebas en Chrome.
- **Archivos afectados:** `app/src/ComponentStudio.tsx`, `app/src/ComponentStudio.css`, `app/src/ComponentStudio.test.tsx`.
- **Commit relacionado:** `cba3e36cf9b4d737a2b4e7bad660536e5594462a`.
- **Reproducción:** Biblioteca de Componentes → desplegar Eléctrica → seleccionar Interruptores → verificar selección, ruta `Eléctrica / Interruptores` y estado vacío → Todos los símbolos → verificar 12 componentes.
- **Resultado de pruebas:** aceptación manual informada por el usuario: 4/4. Las pruebas automatizadas cubren selección, ruta, estado vacío, filtro con membresía y búsqueda activa.
- **Fecha de aceptación:** 2026-11-15.

### LIB-03 — Asociar símbolo maestro a biblioteca/categoría

- **Descripción:** crear una membresía organizativa sin duplicar ni modificar la identidad maestra.
- **Estado:** implementado y probado automáticamente; aceptación manual del usuario pendiente.
- **Archivos afectados:** `app/src/component-catalog/libraries.ts`, `app/src/component-catalog/libraries.test.ts`, `app/src/ComponentStudio.tsx`, `app/src/ComponentStudio.test.tsx`, `app/src/ComponentStudio.css`.
- **Commit relacionado:** commit L2.3 indicado en la entrega.
- **Reproducción:** seleccionar un símbolo sin clasificar y asociarlo a una biblioteca/categoría.
- **Resultado de pruebas:** pruebas de modelo y UI cubren asociación desde categoría/ficha, búsqueda por código, persistencia, retiro, validación de IDs existentes y que el catálogo maestro no se escriba ni altere. Chrome y aceptación del usuario quedan pendientes.
- **Fecha de aceptación:** no aceptada por el usuario.

### LIB-04 — Mover símbolo entre bibliotecas

- **Descripción:** transferir una membresía sin alterar revisiones, terminales, planos ni conexiones.
- **Estado:** pendiente.
- **Archivos afectados:** operación e interfaz no implementadas; previsto en `app/src/component-catalog/libraries.ts`.
- **Commit relacionado:** ninguno.
- **Reproducción:** asociar un borrador a una biblioteca y moverlo a otra; comparar identidad y una instancia CAD previa.
- **Resultado de pruebas:** no ejecutadas; movimiento excluido de L2.1.
- **Fecha de aceptación:** no aceptada por el usuario.

### LIB-05 — Membresías múltiples y retirada de asociación

- **Descripción:** asociar la misma definición a varias bibliotecas y retirar una membresía sin borrar la definición ni las demás asociaciones.
- **Estado:** implementado y probado automáticamente; aceptación manual del usuario pendiente.
- **Archivos afectados:** `app/src/component-catalog/libraries.ts`, `app/src/component-catalog/libraries.test.ts`, `app/src/ComponentStudio.tsx`, `app/src/ComponentStudio.test.tsx`, `app/src/ComponentStudio.css`.
- **Commit relacionado:** commit L2.3 indicado en la entrega.
- **Reproducción:** asociar un símbolo a dos bibliotecas, retirar una y verificar que sigue disponible en la otra y en Todos los símbolos.
- **Resultado de pruebas:** modelo y UI prueban el mismo símbolo en varias categorías de una biblioteca y otra biblioteca, no duplicar la misma terna y retirar solo la membresía elegida sin borrar la definición. Chrome y aceptación del usuario quedan pendientes.
- **Fecha de aceptación:** no aceptada por el usuario.

### LIB-06 — Editar, duplicar y archivar con seguridad referencial

- **Descripción:** administrar símbolos y obsolescencia sin referencias rotas ni borrado silencioso de definiciones usadas.
- **Estado:** pendiente.
- **Archivos afectados:** flujos no implementados; catálogo vigente en `app/src/component-catalog/catalog.ts`.
- **Commit relacionado:** ninguno.
- **Reproducción:** editar/duplicar/archivar una definición que tenga una instancia en un plano y comprobar historial y referencias.
- **Resultado de pruebas:** no ejecutadas; L2.1 no expone estas acciones.
- **Fecha de aceptación:** no aceptada por el usuario.

## Editor vectorial

### VEC-01 — Selección y arrastre individual de vértices

- **Descripción:** seleccionar cada vértice del polígono y arrastrarlo sin cambiar los otros.
- **Estado:** rechazado en la prueba funcional anterior; la corrección posterior tiene pruebas automatizadas, pero falta nueva aceptación manual.
- **Archivos afectados:** `app/src/component-catalog/SymbolVectorEditor.tsx`, `app/src/component-catalog/SymbolVectorEditor.test.tsx`.
- **Commit relacionado:** `5a4aeb9`.
- **Reproducción:** crear polígono de cuatro lados, activar Editar vértices y arrastrar cada marcador por separado.
- **Resultado de pruebas:** eventos pointer, coordenadas y vértices no afectados están cubiertos automáticamente; no demuestra interacción real aceptada en Chrome.
- **Fecha de aceptación:** no aceptada por el usuario.

### VEC-02 — Selección/eliminación individual de lados

- **Descripción:** Mayús + clic selecciona un segmento; Supr elimina solo ese lado y deja una ruta abierta editable.
- **Estado:** rechazado en la prueba funcional anterior; la corrección posterior tiene pruebas automatizadas, pero falta nueva aceptación manual.
- **Archivos afectados:** `app/src/component-catalog/SymbolVectorEditor.tsx`, `app/src/component-catalog/SymbolVectorEditor.test.tsx`.
- **Commit relacionado:** `5a4aeb9`.
- **Reproducción:** sobre un cuadrilátero, Mayús + clic en un lado, presionar Supr, comprobar que quedan los otros segmentos y que no hay relleno.
- **Resultado de pruebas:** selección, borrado, ruta abierta, ID y undo/redo están cubiertos automáticamente; aceptación Chrome pendiente.
- **Fecha de aceptación:** no aceptada por el usuario.

### VEC-03 — Dibujo de Línea libre desde geometría existente (C1)

- **Descripción:** iniciar una línea sobre un vértice o segmento existente, seguir el puntero en cualquier ángulo y no mover la geometría subyacente.
- **Estado:** probado automáticamente; aceptación manual pendiente.
- **Archivos afectados:** `app/src/component-catalog/SymbolVectorEditor.tsx`, `app/src/component-catalog/SymbolVectorEditor.test.tsx`, `docs/PLAN_INCREMENTAL.md`.
- **Commit relacionado:** `d6899b5`.
- **Reproducción:** crear polígono abierto, elegir Línea, iniciar en el vértice y arrastrar una diagonal arriba y abajo.
- **Resultado de pruebas:** tests pointer sobre vértice y overlay de lado confirman extremos libres y polígono intacto; Chrome no verificado.
- **Fecha de aceptación:** no aceptada por el usuario.

### VEC-04 — Imán geométrico calibrable e independiente de cuadrícula

- **Descripción:** ajustar vértices/extremos con tolerancia en píxeles, mostrar objetivo, sin crear conexión semántica automática.
- **Estado:** pendiente.
- **Archivos afectados:** control y algoritmo no implementados; `SymbolVectorEditor.tsx` conserva ajuste a cuadrícula existente.
- **Commit relacionado:** ninguno.
- **Reproducción:** alternar cuadrícula e imán independientemente, variar tolerancia y probar captura activada/desactivada.
- **Resultado de pruebas:** no existen pruebas de esta función.
- **Fecha de aceptación:** no aceptada por el usuario.

### VEC-05 — Inspector contextual de formas

- **Descripción:** propiedades de círculo/elipse cambian según herramienta u objeto y se reflejan en la geometría SVG.
- **Estado:** probado automáticamente; comprobación y aceptación manual pendientes.
- **Archivos afectados:** `app/src/component-catalog/SymbolVectorEditor.tsx`, `app/src/component-catalog/SymbolVectorEditor.test.tsx`.
- **Commit relacionado:** `5a4aeb9`.
- **Reproducción:** crear círculo, editar diámetro; crear elipse, editar ancho/alto y verificar que el círculo previo no cambie.
- **Resultado de pruebas:** pruebas DOM cubren configuraciones, geometría, undo/redo y persistencia local del editor; no hay aceptación visual del usuario registrada.
- **Fecha de aceptación:** no aceptada por el usuario.

### VEC-06 — Acceso y desplazamiento del inspector derecho

- **Descripción:** acceder mediante scroll a todas las propiedades inferiores en diferentes tamaños y zoom del navegador.
- **Estado:** pendiente.
- **Archivos afectados:** layout e inspector de `app/src/ComponentStudio.css` y `app/src/component-catalog/SymbolVectorEditor.tsx`.
- **Commit relacionado:** ninguno para la corrección de scroll.
- **Reproducción:** seleccionar una línea y desplazarse hasta las últimas propiedades con rueda y barra vertical.
- **Resultado de pruebas:** no hay verificación visual responsiva registrada.
- **Fecha de aceptación:** no aceptada por el usuario.

### VEC-07 — Alinear, distribuir y ordenar objetos

- **Descripción:** alineación/distribución geométrica y cambios reales del orden SVG, con undo/redo.
- **Estado:** pendiente.
- **Archivos afectados:** operaciones no implementadas.
- **Commit relacionado:** ninguno.
- **Reproducción:** seleccionar tres figuras, alinear y distribuir; traer una al frente y enviarla al fondo.
- **Resultado de pruebas:** no ejecutadas.
- **Fecha de aceptación:** no aceptada por el usuario.

### VEC-08 — Agrupación y edición colectiva

- **Descripción:** agrupar, transformar proporcionalmente, aplicar estilos colectivos y editar miembros sin perder geometría.
- **Estado:** pendiente de aceptación funcional integral.
- **Archivos afectados:** `app/src/component-catalog/vector-groups.ts`, `app/src/component-catalog/SymbolVectorEditor.tsx`.
- **Commit relacionado:** capacidades incluidas en `5a4aeb9`; aceptación integral no registrada.
- **Reproducción:** dibujar primitivas, agrupar, mover/escalar, cambiar estilo, editar una primitiva, duplicar, desagrupar y persistir.
- **Resultado de pruebas:** existen pruebas automatizadas parciales; el flujo completo visual no está aprobado.
- **Fecha de aceptación:** no aceptada por el usuario.

### VEC-09 — Menú Más acciones sobre el lienzo

- **Descripción:** menú completo, legible y operable por ratón/teclado sin recorte por el toolbar o el lienzo.
- **Estado:** probado automáticamente; aceptación visual pendiente.
- **Archivos afectados:** `app/src/component-catalog/FloatingActionsMenu.tsx`, `floating-menu-position.ts`, sus pruebas y `app/src/ComponentStudio.css`.
- **Commit relacionado:** `5a4aeb9`.
- **Reproducción:** abrir Más acciones, activar una opción, cerrar con Escape/fuera y repetir con ventana estrecha.
- **Resultado de pruebas:** tests DOM cubren apertura/cierre, comandos y cálculo de posición; prueba visual Chrome no registrada como aceptada.
- **Fecha de aceptación:** no aceptada por el usuario.

## L2.3 — Asociación y retirada de símbolos en categorías

**Alcance:** desde una categoría se pueden asociar uno o varios símbolos existentes buscando por nombre/código, revisar miniatura y confirmar o cancelar. La ficha del símbolo también permite asociarlo a bibliotecas/categorías y consultar sus ubicaciones. Retirar quita solo la membresía exacta, no la definición maestra ni sus demás ubicaciones. `LibraryMembership` se identifica por símbolo maestro + biblioteca + categoría; asociaciones en destinos distintos están permitidas, los duplicados exactos no.

**Integridad:** las operaciones escriben exclusivamente el registro organizativo independiente. Se valida el ID del símbolo contra el catálogo. No se modifican ComponentRecord/ComponentRevision, terminales, geometría, estados, instancias CAD ni conexiones. Se conserva compatibilidad con membresías previas sin categoría.

**Automated gate:** `npm test -- --run` — 133 pruebas en 20 archivos; focalizadas — 22 pruebas; build y lint pasan. El navegador independiente confirmó asociación, persistencia tras recarga, retirada y disponibilidad en Todos los símbolos. Catálogo maestro intacto; captura final `%TEMP%\AeroCircuitStudio-L23-Chrome.png`. La aceptación manual del usuario sigue pendiente; SHA indicado en la entrega.

**Siguiente diseño, no implementado:** la futura clasificación permitirá seleccionar independientemente niveles 1, 2 y 3; «Todos» equivale a los tres y subconjuntos como 1+3 son válidos. Una identidad maestra podrá reutilizar una representación común o tener representaciones específicas, pero solo se declarará específica si su geometría existe. La clasificación no cambiará identidad/revisión. CAD permitirá mezclar niveles en una hoja y cada instancia registrará la representación elegida; el nivel del documento y ATA no filtrarán obligatoriamente símbolos. Revisar ADR-003 con ADR-008 al especificar esa fase. L2.3 no implementa niveles.

## CAD-LIB-01 — Integrar bibliotecas administrables en el Editor CAD

- **Descripción:** conectar la pestaña Biblioteca del CAD al mismo `LibraryRegistry` que usa el Estudio de Componentes; listar Todos los símbolos, Sin clasificar, bibliotecas activas y categorías/subcategorías con conteos; filtrar por membresías y permitir buscar globalmente. ATA y nivel documental no restringen qué representación puede insertarse.
- **Estado:** implementado; probado automáticamente y en Chrome independiente; **aceptación manual del usuario pendiente**.
- **Archivos afectados:** `app/src/App.tsx`, `app/src/App.css`, `app/src/interface.test.tsx`, `docs/REGISTRO_ACEPTACION_FUNCIONAL.md`, `docs/PLAN_INCREMENTAL.md`.
- **Commit relacionado:** se registrará en la entrega de este incremento.
- **Reproducción:** en el CAD, abrir Biblioteca; revisar las bibliotecas activas; abrir Eléctrica → Interruptores y verificar las representaciones asociadas; seleccionar una representación e insertarla en una hoja con nivel distinto; verificar que aparece en el esquema y conserva la referencia de la representación. La clasificación ATA de documentos no forma parte de este incremento.
- **Resultado de pruebas:** la prueba de interfaz verifica registro y membresías compartidas, categorías anidadas, búsqueda global, catálogo completo de variantes, inserción de representación Nivel 2 en hoja Nivel 1 y que navegar/insertar no modifica el catálogo maestro. Chrome independiente confirmó el árbol, membresía, selector de representación e inserción. `npm test`, build, lint y `git diff --check` se ejecutan para la entrega.
- **Fecha de aceptación:** pendiente; no marcar aceptada hasta confirmación expresa del usuario.

**Límite:** no se implementa navegación ni clasificación documental ATA en la pestaña Proyecto. Se conserva ATA como metadato existente; no se usa para filtrar símbolos. No se generaron representaciones nuevas ni se modificaron bibliotecas, definiciones maestras, terminales o conexiones por navegar o insertar.

## CAD-01 — Inserción visible de símbolos en el lienzo

- **Descripción:** al soltar o insertar una representación desde la Biblioteca, crear una instancia JointJS en el grafo de la hoja, hacerla visible y seleccionada cerca del punto de colocación; mantener su referencia maestra, revisión, representación y terminales al mover y guardar/abrir el proyecto.
- **Estado:** corrección implementada; pruebas automatizadas y comprobación automatizada en Chrome independiente completadas. **Aceptación manual del usuario pendiente.**
- **Archivos afectados:** `app/src/App.tsx`, `app/src/App.css`, `app/src/cad-operations.ts`, `app/src/cad-integration.test.ts`, `app/src/joint-paper-lifecycle.test.tsx`, `docs/REGISTRO_ACEPTACION_FUNCIONAL.md`, `docs/PLAN_INCREMENTAL.md`.
- **Commit relacionado:** commit individual CAD-01 que contiene este registro; SHA se comunica en la entrega.
- **Causa raíz:** `main.tsx` monta la aplicación dentro de React `StrictMode`. El efecto de `App.tsx` entregaba el mismo nodo host React a `dia.Paper`; `paper.remove()` eliminaba ese nodo en la limpieza de desarrollo de StrictMode y el segundo montaje de Paper quedaba separado del DOM. El estado mostraba éxito sin una superficie SVG conectada. Además, la inserción trataba el punto de drop como esquina superior izquierda, no como ancla de colocación.
- **Corrección:** JointJS recibe un nodo hijo de montaje que posee y retira sin quitar el host React. La inserción comprueba host, grafo y registro real de la celda; centra el símbolo en el ancla convertida a coordenadas locales, aplica el ajuste configurado, limita su posición a la hoja, selecciona la instancia y solo informa éxito después de comprobar que la celda está en el grafo.
- **Reproducción:** en el CAD, seleccionar Biblioteca → Eléctrica → Generadores (o Todos los símbolos), arrastrar Fuente DC genérica al lienzo, seleccionarla y moverla, guardar JSON y abrirlo de nuevo. Confirmar que la instancia SVG y sus terminales continúan visibles.
- **Resultado automatizado:** `npm test -- --run` — 139 pruebas en 21 archivos pasan; `npm run build` — TypeScript/Vite pasan (aviso de bundle principal 1,044.61 kB, sobre el umbral de 500 kB); `npm run lint` pasa; `git diff --check` pasa con avisos informativos LF/CRLF. La prueba StrictMode confirma que el host React permanece conectado y JointJS monta su SVG; pruebas CAD confirman posición centrada, referencias/revisión/terminales y serialización/deserialización.
- **Resultado Chrome (2026-11-15):** Chrome 157 independiente, `http://127.0.0.1:5173/`, contexto aislado temporal. Se activó el `drop` de la tarjeta Fuente DC genérica (`generic.dc-source::L3`), se comprobó un `.joint-element` SVG real y visible; eventos de ratón CDP movieron la celda de `translate(675,300)` a `translate(740,260)` y permaneció seleccionada. El botón Guardar produjo JSON con una celda y una instancia, ID maestro `generic.dc-source`, terminales `positive/negative` y posición `{x:740,y:260}`; abrir ese JSON restauró la celda visible con la misma posición y referencia. Captura: `C:\Users\jose_\AppData\Local\Temp\AeroCircuitStudio-CAD-01-final.png`. El registro/plan/catálogo local del usuario no se usó para esta prueba.
- **Límite:** no se modificó la geometría maestra de Fuente DC. El defecto de diseño que el usuario reporta en esa geometría sigue pendiente de inspección. La prueba CDP automatiza la interacción en Chrome y no equivale a la aceptación manual solicitada.
- **Fecha de aceptación:** pendiente.

## UI-RIBBON-01 — Cintas superiores específicas por pestaña

- **Descripción:** cada pestaña estándar de la cinta superior muestra únicamente sus grupos pertinentes; las pestañas especiales conservan sus paneles propios y Simulación/Troubleshooting no aparentan ejecutar funciones inexistentes.
- **Estado:** implementado; probado automáticamente; validación visual/manual del usuario pendiente.
- **Archivos afectados:** `app/src/App.tsx`, `app/src/App.css`, `app/src/interface.test.tsx`, `docs/REGISTRO_ACEPTACION_FUNCIONAL.md`.
- **Commit relacionado:** commit UI-RIBBON-01; SHA se comunica en la entrega.
- **Causa raíz:** `activeRibbonTab` cambiaba la selección visual, pero la cinta común renderizaba en conjunto los mismos grupos para todas las pestañas estándar.
- **Corrección:** los grupos Archivo, Inicio, Insertar, Biblioteca, Diseño, Herramientas, Ver y Ayuda se renderizan de forma condicional y diferenciada. Biblioteca abre/enfoca el panel y su búsqueda; Diseño controla cuadrícula, ajuste y guías; Ver contiene zoom y paneles; los comandos no implementados permanecen deshabilitados o informativos. Interacción conserva su cinta. Simulación y Troubleshooting conservan el aviso de función pendiente. Cambiar de pestaña no altera deliberadamente el grafo ni su selección.
- **Reproducción:** abrir el CAD y cambiar entre Inicio, Insertar, Biblioteca, Diseño, Herramientas, Ver y Ayuda; comprobar que cada cinta difiere. Confirmar que Biblioteca muestra el árbol, Diseño cambia la cuadrícula, Ver cambia zoom/paneles, y que Interacción conserva sus controles mientras Simulación/Troubleshooting siguen indicando sus límites.
- **Resultado automatizado:** `npm test -- --run` — 143 pruebas en 21 archivos pasan; `npm run build` — TypeScript/Vite pasan; `npm run lint` pasa; `git diff --check` se registra para el commit. Build advierte que el bundle principal supera 500 kB minificado.
- **Validación Chrome:** pendiente. El servidor local identificado sirve el código actualizado en `127.0.0.1:5173`, pero las herramientas no pudieron tomar control de la ventana Chrome existente para inspección visual. El snapshot disponible correspondía a una página con bundle anterior. El usuario deberá recargar la página y realizar la prueba manual; no se marca aceptada.
- **Fecha de aceptación:** pendiente de confirmación expresa del usuario.

## CAD-02 — Espacio ajustable y desplazamiento de la galería de símbolos

- **Descripción:** permitir ajustar el espacio vertical asignado a la galería inferior de símbolos y navegar su contenido con scroll interno cuando hay muchos resultados.
- **Estado:** pendiente; no implementado en CAD-01.
- **Archivos afectados:** `app/src/App.tsx`, `app/src/App.css` (pendiente). La implementación actual fija `.symbol-gallery-panel` a `height: 230px; flex: none`; `.symbol-grid` tiene scroll vertical, pero el panel no se puede redimensionar.
- **Commit relacionado:** ninguno.
- **Reproducción:** ampliar el número de resultados de Biblioteca → Eléctrica → Generadores y tratar de aumentar el alto del recuadro; verificar que se puede ajustar el separador y recorrer la galería sin desplazar otras zonas.
- **Resultado de pruebas:** no implementado ni probado.
- **Fecha de aceptación:** pendiente.

## VEC-10 — Recortar círculo/elipse en arcos editables

- **Descripción:** permitir cortar/eliminar una parte del contorno de un círculo o elipse y conservar los arcos/resultados vectoriales abiertos de forma editable.
- **Estado:** pendiente; no implementado.
- **Archivos afectados:** editor vectorial, modelo de geometría y pruebas aún por definir.
- **Commit relacionado:** ninguno.
- **Reproducción:** crear un círculo de ensayo, ejecutar una operación de corte para retirar aproximadamente una mitad y confirmar que el resultado es un arco abierto editable, no un círculo completo ni una máscara visual.
- **Resultado de pruebas:** no implementado ni probado.
- **Fecha de aceptación:** pendiente.

## SYM-01 — Revisión de geometría de Fuente DC genérica

- **Descripción:** inspeccionar el símbolo maestro de Fuente DC genérica y reproducir el error de diseño indicado por el usuario. Determinar la geometría esperada con referencia autorizada antes de corregirla.
- **Estado:** pendiente de diagnóstico y referencia; la geometría maestra no fue modificada durante CAD-01.
- **Archivos afectados:** definición vigente de `generic.dc-source` en el catálogo y documentación de procedencia (pendiente de identificar).
- **Commit relacionado:** ninguno para revisión de geometría.
- **Reproducción:** abrir el catálogo maestro, inspeccionar la representación Nivel 3 de Fuente DC genérica y compararla con la evidencia/referencia indicada por el usuario. Confirmar que la identidad y revisión de definición se preservan en un futuro cambio autorizado.
- **Resultado de pruebas:** durante CAD-01 se verificó que esa misma definición/representación queda referenciada por la instancia; no se evaluó ni corrigió la fidelidad del símbolo.
- **Fecha de aceptación:** pendiente.

**Conflicto de identificadores:** algunas instrucciones recientes mencionan VEC-07 para el inspector recortado, pero el registro existente ya usa VEC-07 para alineación/distribución. Se conserva el identificador vigente: el inspector recortado sigue en **VEC-06** y **VEC-07** sigue siendo alineación/distribución. No se renumeran incidencias existentes.

## CONN-01 — Especificación de conductores, tuberías y ductos

- **Descripción:** separar representación gráfica/documental, topología/conectividad y comportamiento físico/operacional para líneas eléctricas y conducciones de fluidos; documentar clases, referencias, perfiles de patrón y transición compatible con enlaces JointJS existentes.
- **Estado:** PROPUESTA NO APROBADA; ADR-009 ampliada con la revisión de las cuatro referencias descritas por el usuario y pendiente de revisión técnica. No implementar herramientas todavía.
- **Archivos afectados:** `docs/ADR-009-conductores-tuberias-ductos.md`, `docs/REGISTRO_ACEPTACION_FUNCIONAL.md`.
- **Commit relacionado:** versión inicial `1092d60ed47fdeefc76df54db64f7a9c7b7befff`; revisión documental actual en un commit independiente, SHA en la entrega.
- **Reproducción/revisión:** leer ADR-009; revisar inventario `dia.Link`/`WireConnection`, el contrato propuesto para los dominios (incluida lubricación), la matriz R1–R4, las fichas de conexión y el flujo de edición.
- **Resultado de pruebas:** no se ejecutan pruebas de aplicación porque este incremento solo modifica documentación; `git diff --check` es el gate automatizado. Las pruebas futuras quedan descritas en ADR-009.
- **Referencias:** no se encontraron los cuatro originales de imagen entre los adjuntos de esta tarea. Solo está disponible la descripción textual del usuario. El DOCX local contiene evidencia eléctrica relacionada, pero no se presume que corresponda a R1 ni se usa para atribuir patrones a R2–R4. Las capturas hidráulica, combinada y de lubricación quedan pendientes; se solicita incorporar los originales en `referencias/` o adjuntarlos para la siguiente revisión.
- **Fecha de aceptación:** pendiente.

## FASE-0/FASE-1 — Selección múltiple del CAD y terminales del Estudio de Componentes

- **Alcance:** estabilizar el servidor local y permitir selección múltiple de símbolos en el CAD y de terminales en el editor vectorial del Estudio de Componentes. No incluye alineación, orden visual ni herramientas de conexión.
- **Fase 0 — estado observado (2026-11-16):** rama `feature/interaccion`, HEAD inicial `f3768543eb33aa376205dbea1d566f4d2a9019d2`; el worktree estaba limpio antes de estos cambios. Al inicio no había proceso escuchando en `127.0.0.1:5173` ni `:5174`, y ambas solicitudes fallaban por conexión rechazada. El catálogo por defecto declara 12 componentes. No se pudo reconstruir el estado anterior de 13 componentes porque requiere inspeccionar el almacenamiento del origen/puerto anterior; no se leyó, modificó, borró ni fusionó almacenamiento del navegador. Por tanto el componente 13 permanece sin identificar y el conteo 12 corresponde al catálogo por defecto, no a todos los orígenes del navegador.
- **Origen y respaldo:** la aplicación guarda catálogo (`aerocircuit.component-catalog.v1`), registro de bibliotecas (`aerocircuit.library-registry.v1`) y editor de componentes (`aerocircuit.component-lab.v1`) en `localStorage`. Esquemas/proyectos CAD se exportan como JSON mediante Archivo → Guardar; el Estudio de Componentes permite exportar el catálogo maestro. `http://127.0.0.1:5173` y `http://127.0.0.1:5174` son orígenes distintos y sus `localStorage` no se comparten; `localhost` y `127.0.0.1` también son hosts distintos. Cambiar ruta o query no separa el almacenamiento dentro del mismo esquema/host/puerto. No se migró dato alguno. Antes de una migración futura, exportar desde cada origen los proyectos CAD y catálogo, y respaldar individualmente los tres valores `localStorage` de cada origen mediante una exportación explícita del navegador; comparar esos respaldos y revisarlos antes de decidir cualquier combinación. La interfaz actual no exporta el registro ni todos los datos del editor vectorial en un paquete de respaldo único.
- **URL de trabajo:** `http://127.0.0.1:5174/`. `app/vite.config.ts` fija host/puerto y `strictPort` para que Vite falle explícitamente si 5174 está ocupado, en vez de servir en otro puerto. Rollback: revertir solo esa línea/configuración para volver al host/puerto por defecto de Vite.
- **Fase 1 — comportamiento:** en el CAD clic reemplaza la selección, Ctrl/Meta + clic alterna el elemento y Mayús + clic lo añade; el resaltado existente refleja cada elemento seleccionado y el inspector indica el total. Clic en blanco despeja la selección. Estas operaciones solo actualizan selección y no cambian geometría, terminales ni conexiones. En el Estudio de Componentes, Ctrl/Meta y Mayús permiten alternar/agregar terminales identificadas; sus IDs y coordenadas se muestran mientras hay varias seleccionadas. Los terminales se mantienen separados de IDs de figuras y vértices y un clic modificador no inicia el arrastre del terminal.
- **Archivos afectados:** `app/vite.config.ts`, `app/src/selection.ts`, `app/src/selection.test.ts`, `app/src/App.tsx`, `app/src/component-catalog/SymbolVectorEditor.tsx`, `app/src/ComponentStudio.css`, `app/src/ComponentStudio.test.tsx`.
- **Impacto relacionado:** CAD: eventos de selección de celdas JointJS y estado del inspector; no altera operaciones/serialización de cables. Estudio: selección de terminales en el editor vectorial y estado del inspector; IDs de terminal existentes son las claves de selección. No cambia catálogo, símbolos maestros, persistencia, biblioteca o definición de puertos.
- **Pruebas automatizadas:** pendiente de registrar el gate completo abajo antes del commit.
- **Validación manual Chrome:** pendiente de ejecutar Ctrl + clic y Mayús + clic con el ratón en dos símbolos del CAD insertados durante la sesión, y seleccionar P1/P2 en el Estudio. No aceptar esta fase hasta completar esa prueba manual y revisar el commit.
- **Rollback funcional:** revertir únicamente el commit de esta fase en `feature/interaccion`; conservar el registro maestro y no borrar `localStorage`. El cambio de selección es efímero y no requiere transformación de datos.
- **Aceptación:** pendiente de aceptación expresa del usuario.

## DB-01 — Arquitectura de persistencia MariaDB

- **Estado:** diagnóstico y diseño documentados; pendiente de revisión/aprobación del usuario. No se creó base, usuario, API o tabla y no se ejecutaron migraciones ni importaciones.
- **Documento:** `docs/ADR-010-persistencia-mariadb.md` contiene inventario actual, estado verificado de MariaDB/WampServer, modelo entidad-relación, claves/constraints, arquitectura API, estrategia de backup/restauración y etapas DB-01–DB-05.
- **Entorno confirmado (2026-11-16):** WampServer MariaDB `11.4.9-MariaDB` en puerto `3307`, servicio `wampmariadb64` Running; MySQL `8.4.7` permanece separado en `3306`, `wampmysqld64` Running; Apache `wampapache64` Running en `80` y `8055`; phpMyAdmin `5.2.3` responde HTTP 200 y presenta destinos MySQL/MariaDB, sin iniciar sesión. Node `24.22.1`, npm `12.0.2`. Consulta de sólo lectura verificó versión/comentario/puerto del servidor en 3307. No se leyeron tablas de otros proyectos ni se alteraron servicios.
- **Persistencia inventariada:** `aerocircuit.component-catalog.v1`, `aerocircuit.library-registry.v1` y `aerocircuit.component-lab.v1` están en localStorage separado por origen. El catálogo predeterminado tiene 12 componentes y se usa cuando la clave no existe; el dato 13 del origen 5173 no está recuperado ni declarado perdido. El CAD mantiene proyecto/grafos/hojas/conexiones en memoria y exporta/abre `.aerocircuit.json`; sin exportación, ese estado no sobrevive cierre/recarga. Se propone respaldo exacto separado para 5173/5174 antes de cualquier importación.
- **Resultado automático:** inspección de worktree y `git diff --check`; no se ejecutaron tests, builds ni lint porque la fase solo diagnostica/documenta.
- **Validación manual/productiva:** no aplica a DB-01; no se creó almacenamiento persistente nuevo ni hubo cambio en producción.
- **Aceptación:** detenida para revisión expresa del diseño antes de DB-02.
- **Actualización de contratos (2026-11-16):** ADR-010 precisa IDs estables, revisiones/representaciones inmutables, ATA documental, snapshots compatibles con JSON v1, drafts explícitos recuperables, optimistic concurrency, transacciones, respuestas de error y pruebas de integridad para DB-02/DB-04. No se cambia el estado de aprobación del diseño.
