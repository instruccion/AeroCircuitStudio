# ADR-004: Runtime de interacción discreta

- **Estado:** adoptado para Interacción V1, exclusivamente demostrativa.
- **Fecha:** 2026-11-14.

## Contexto

La interfaz necesita permitir comandos sobre instancias para comprobar estados visuales, sin declarar simulación física ni modificar las definiciones maestras, la topología o el documento de diseño.

## Decisión

1. Los contratos (`InteractionAction`, `InteractionEvent`, controles, variables, observables, restricciones, fallas y estado runtime) y el reducer puro residen en `app/src/interaction/`, separados del catálogo y de JointJS.
2. El runtime de sesión se indexa por ID de instancia; el modelo demostrativo se resuelve por referencia de comportamiento `demo.interaction.*.v1`. Compatibilidad por ID de definición cubre catálogos locales anteriores que no tengan esa referencia.
3. La acción SPST `toggle` cambia `open`/`closed`. El pulsador acepta `press` desde `released` y `release` desde `pressed`; comandos repetidos/incompatibles se rechazan y se registran.
4. Los estados y eventos son efímeros en memoria. No se escriben en `ComponentDefinition`, el catálogo local, `ComponentInstance`, JSON de esquema, grafo JointJS ni conexiones.
5. El modo Interacción bloquea movimiento y edición de enlaces en JointJS, conexión de terminales, inserción, transformación, propiedades, operaciones de hojas, historial, apertura y guardado desde las herramientas de diseño. La selección/consulta sigue habilitada.
6. El estado se representa con una anotación SVG marcada `DEMO` en el DOM de la vista, sin cambiar geometría SVG ni JSON de JointJS. No se animan flujos ni se calculan variables físicas.
7. Edición de parámetros, variables calculadas e inyección de fallas se muestran pendientes y deshabilitadas. Simulación y Troubleshooting permanecen en estados informativos pendientes.

## Consecuencias y límites

- La salida `result` se declara `discrete_demonstration` y `calculated: false`; las observaciones contienen únicamente el estado discreto solicitado/operativo.
- El pulsador se libera mediante un comando `Liberar` explícito; no existe temporizador ni lógica de rebote.
- El nuevo pulsador DEMO está en el catálogo por defecto. Un catálogo guardado en `localStorage` antes de esta fase no se migra ni modifica silenciosamente; para esa copia, el pulsador no aparecerá hasta que el usuario importe/actualice el catálogo conscientemente. El SPST existente conserva fallback compatible.
- Esta base no afirma que el comportamiento sea aeronáuticamente validado, ni modifica continuidad eléctrica de la topología.

## Verificación

Pruebas unitarias cubren transiciones, rechazo, reset, eventos, estados sin magnitudes físicas, overlays DOM sin cambio de grafo y catálogo maestro inalterado. Prueba de interfaz cubre selección de SPST y ciclo pulsar/liberar. Resultado final: `npm test` 45 pruebas/7 archivos; `npm run build` correcto (aviso de chunk 877.63 kB); `npm run lint` limpio. Computer Use no pudo abrir Chrome por falta de certeza sobre la URL actual, así que no hay prueba visual manual; detalle en `docs/PLAN_INCREMENTAL.md`.
