# ADR-002: Biblioteca maestra y Estudio de Componentes

- **Estado:** adoptado para prototipo local Fase 2.
- **Fecha:** 2026-11-14.

## Contexto

El editor CAD no debe poseer definiciones técnicas. Símbolo, componente, terminales, parámetros, referencias de comportamiento, fallas, aplicabilidad y estados de validación requieren identidad independiente y versionada. No hay una fuente de fabricante validada para parametrizar las plantillas genéricas.

## Decisiones

1. La biblioteca es un módulo React independiente (`ComponentStudio`) y una capa de dominio/repository separada (`component-catalog`). La interfaz solo manipula contratos TypeScript; el repositorio actual es `localStorage`, y JSON es el formato de intercambio. La decisión aprobada de infraestructura para la persistencia compartida es MariaDB mediante una API separada. La conversión no está implementada; mientras tanto el guardado local sigue asociado al navegador/origen. No importar datos existentes sin respaldo y autorización expresa.
2. Un `ComponentRecord` contiene revisiones; cada revisión define geometría SVG original, dominios múltiples, ATA independiente, puertos tipados por `interfaceId`, parámetros, referencia de comportamiento, fallas, aplicabilidad y tres estados de validación. Se incluyen nueve plantillas genéricas de borrador y sin valores técnicos inventados.
3. Las conexiones comparan dominio e interfaz, no la posición geométrica ni solo `input/output`. Conversor explícito produce diagnóstico condicional o no evaluable. Un resultado `valid` significa coincidencia de interfaz declarada, no seguridad física.
4. Las instancias CAD guardan la revisión y versión en su registro, con los puertos y datos gráficos en el snapshot del grafo. Esto evita que el catálogo reescriba instancias existentes. El editor actual carga la revisión vigente al insertar. Una acción de actualización explícita de instancias queda para siguiente incremento.
5. JointJS sigue siendo el renderer CAD. Sus grupos/terminales geométricos se alimentan desde las posiciones locales de la revisión; la biblioteca maestra no depende del formato interno JointJS.
6. Se usa Ajv 8.20.0, licencia MIT, para Draft 2020-12 ([paquete Ajv](https://www.npmjs.com/package/ajv), [especificación JSON Schema 2020-12](https://json-schema.org/draft/2020-12)). JointJS Community 4.3 permanece MPL-2.0 y se deben conservar sus avisos al distribuir el prototipo ([licencia JointJS](https://www.jointjs.com/license), [documentación de puertos](https://docs.jointjs.com/learn/features/ports/)). No se incorpora un SDK comercial.
7. Los cambios a borradores actuales se permiten. La interfaz previene editar revisiones que ya estén aprobadas o que no sean la revisión vigente; se crea una nueva revisión para continuar. La transición de estados es una anotación editorial, no una aprobación técnica automatizada.

## Consecuencias y límites aceptados

- El diseño ya permite dominios e interfaces diferentes, puertos con causalidad/convenio matemático, parámetros con unidad/fuente, historial, referencias ATA, aplicabilidad y fallas.
- La UI actual edita identificación, geometría path/primitivas simples, posiciones y metadatos básicos de puertos, parámetros, contratos de comportamiento, fallas y validación. No implementa todavía todas las operaciones de variables/restricciones, importador SVG saneado, polilínea/arco/texto/reflexión, nodos/handles ni consulta interactiva de revisiones antiguas.
- El JSON Schema verifica forma general; validaciones complementarias comprueban IDs, referencias de revisión, puertos, coordenadas y un subconjunto seguro de caracteres de path SVG. Debe profundizarse el esquema anidado y realizarse auditoría del importador antes de usar archivos externos de confianza desconocida.
- El catálogo se guarda en `localStorage`, no en un archivo JSON automático. Exportar descarga el documento JSON y el usuario puede volverlo a importar.
- La compatibilidad del CAD actual todavía usa un adaptador de `isPortCompatible`; el validador detallado existe y está probado como servicio separado. Integrar diagnósticos en la interacción CAD queda en el incremento siguiente.
- No existe modelo físico ejecutable ni datos aeronáuticos aprobados.

## Rollback

Retirar la entrada de navegación y el componente `ComponentStudio` para ocultar el módulo, manteniendo intacto el editor. No borrar `localStorage` ni catálogos JSON exportados. Los cambios al contrato deben conservar versiones y parsers compatibles; nunca truncar o migrar automáticamente catálogos de usuario.

## Verificación

Se añadieron pruebas unitarias de catálogo/serialización/compatibilidad y render de las siete pestañas. Resultado final: build TypeScript/Vite pasa con advertencia de chunk grande; 4 archivos de pruebas y 22 pruebas pasan; lint limpio. La respuesta HTTP local para `/` y el módulo TSX fue 200. El host de automatización del navegador no estuvo disponible, por lo que la inspección visual manual queda pendiente.
