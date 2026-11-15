# ADR-006: Ensayos aislados y flujo interno de revisión de símbolos

**Estado:** aceptado para el incremento preparatorio local
**Fecha:** 2026-11-14

## Diagnóstico

Antes de este incremento, `ComponentStudio` ya permitía editar geometría SVG básica, niveles/variantes, campos de puertos y parámetros, y guardar el catálogo en `localStorage`. No tenía un laboratorio separado ni una transición de revisión con responsable/evidencia. El catálogo y el editor no deben delegar su identidad maestra al grafo JointJS.

## Decisiones

- El laboratorio usa una clave de almacenamiento distinta y documentos versionados (`aerocircuit.component-lab.v1`). Cada ensayo conserva un snapshot de la revisión maestra al crearse; los enlaces del ensayo identifican instancia y puerto. Guardar un ensayo no escribe el catálogo.
- La coincidencia de conexión del laboratorio solo compara dominio e interfaz declarados. No declara validez física.
- Las geometrías importadas aceptan únicamente rutas `path` en un marco local con origen cero; se rechazan elementos activos, atributos de evento, referencias externas, transformaciones y hojas de estilo. El importador no interpreta scripts ni reconoce simbología.
- Las transiciones internas requieren responsable; registrar revisión requiere evidencia; aprobar requiere revisión y evidencia previas. La aprobación se almacena como `approved_for_library`, establece `externalApproval: none` y no afirma aprobación de fabricante o autoridad. Es un control editorial, no una validación técnica.
- Los campos nuevos de workflow, puertos predeterminados y variantes visuales son opcionales en el catálogo Schema v1 para conservar compatibilidad con catálogos existentes.

## Límites de este incremento

- El laboratorio opera una copia genérica; los modelos demo previos SPST/pulsador siguen siendo comportamientos discretos no físicos. Los demás componentes no calculan salidas.
- El lienzo de laboratorio permite arrastrar instancias y conectar puertos, pero aún no implementa routing ortogonal, rotación interactiva, múltiples definiciones de componentes, undo/redo ni un editor de pruebas de red completo.
- El editor de símbolo mantiene las herramientas geométricas existentes y ahora permite arrastrar terminales; no ofrece todavía herramientas vectoriales completas, edición por ratón de primitivas, sanitización mediante biblioteca SVG dedicada ni evidencias adjuntas con procedencia auditada.
- La aprobación no identifica de forma autenticada al responsable, no es firma electrónica, y no congela una revisión como inmutable en el almacenamiento local. Se debe resolver identidad, auditoría y control de publicación antes de usar el catálogo como fuente aprobada.
- `localStorage` es almacenamiento por navegador/origen, no archivos portables ni SQLite.
- No se ejecutó navegador interactivo. Las pruebas DOM/unitarias y la compilación no verifican gestos reales ni descarga/recuperación en una sesión de usuario.

## Rollback

Revertir solo los cambios del incremento en los contratos/opciones y retirar `component-lab/`; no eliminar ni reemplazar las definiciones existentes del catálogo. El repositorio local anterior conserva datos maestros; las claves de laboratorio son separadas.

## Verificación

Pruebas automatizadas: flujo de aprobación, aislamiento y round-trip del ensayo, IDs de puertos/movimiento, límites de parámetros e importación SVG segura. Resultado de la ejecución al 2026-11-14: 60 pruebas pasan; `npm run build` y `npm run lint` pasan. La build conserva advertencia Vite por chunk minificado mayor de 500 kB.
