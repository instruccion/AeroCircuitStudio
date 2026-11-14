# ADR-003: niveles de representación y bibliotecas ATA

- **Estado:** adoptado para la interfaz de diseño; semántica y catálogo en implementación incremental.
- **Fecha:** 2026-11-14.

## Contexto

El plan de producto prioriza la interfaz CAD y el diseñador gráfico antes de ampliar características técnicas o modelos ejecutables. Una identidad de componente puede tener distintas representaciones gráficas y aparecer en varios capítulos ATA. El nivel de representación no describe escala de zoom.

## Decisión

1. Mantener los niveles como variantes gráficas explícitas: **Nivel 1** (diagrama de bloques del sistema), **Nivel 2** (esquema simplificado del sistema) y **Nivel 3** (esquema del sistema). Una variante no se duplica automáticamente en otros niveles; componentes pueden carecer de uno o varios niveles.
2. La clasificación ATA se almacena separada de los dominios físicos, categorías funcionales y niveles. Una definición puede referenciar varias ATA; el filtrado no crea copias de esa definición.
3. El editor consume variantes y revisiones del catálogo, fija una revisión/snapshot en cada instancia y mantiene JointJS como renderer. No se cambia de dependencia ni se instala otra biblioteca para representar los niveles.
4. El documento de simbología GI-C3-0001 Rev. 1 se considera referencia de diseño para revisión humana, no autorización de redistribución ni manual autorizado de mantenimiento. El texto explicativo de los tres niveles fue inspeccionado en la fuente disponible. La correspondencia exacta con la paginación 10 y la comprobación visual de los ejemplos de páginas 11–14 quedan pendientes; no se copiaron símbolos del documento.
5. Los ejemplos de catálogo y ATA visibles en la interfaz son datos de navegación/maqueta salvo cuando tienen una definición explícita en el repositorio. No se presentan como inventario completo ni como cantidades verificadas.

## Consecuencias

- La filtración CAD debe consultar `level` y `ata` de cada variante/revisión, pero conservar una única identidad técnica.
- Las herramientas de creación deben poder guardar geometrías y posiciones de terminales por variante.
- Los valores técnicos y comportamiento no se infieren de la geometría. Siguen vacíos/no validados hasta que haya procedencia y revisión.
- Los controles dibujados que aún no alteren el modelo (por ejemplo, referencias cruzadas, copiar/pegar, alinear o validar) deben permanecer identificados como pendientes y no reportar éxito operativo.

## Verificación y límites actuales

La interfaz existente conserva JointJS Community 4.3.x (MPL-2.0; ver ADR-001/002). El árbol UI y las pruebas DOM no prueban por sí solos el guardado real, el trazado de conexiones, la exportación ni la fidelidad visual. La suite vigente se registra al finalizar el incremento; validación manual local permanece separada.

## Reversión

Retirar progresivamente los filtros/controles de nivel ATA o devolver la navegación al catálogo anterior sin borrar catálogos ni documentos guardados. Las variantes persistidas deben conservarse aun si una vista de nivel se oculta.
