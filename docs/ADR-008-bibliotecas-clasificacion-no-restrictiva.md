# ADR-008: bibliotecas y clasificación no restrictivas

- **Estado:** propuesta de arquitectura L1; requiere revisión del usuario antes de L2.
- **Fecha:** 2026-11-15.
- **Alcance:** catálogo, bibliotecas, niveles de representación, instancias CAD y clasificación ATA.
- **Evoluciona:** ADR-002 y ADR-003. No elimina ni reescribe esas decisiones históricas.

## Contexto y diagnóstico del modelo actual

La inspección de `app/src/component-catalog/types.ts`, `catalog.ts`, `cad-adapter.ts`, `app/src/domain.ts`, `App.tsx` y `ComponentStudio.tsx` encontró:

1. `ComponentRecord.id` ya sirve como identidad maestra y `ComponentRevision` guarda familia, dominios, ATA, símbolo, variantes y puertos. No hay entidades `Library`, `LibraryCategory` o membresías biblioteca-símbolo; `family`/`subcategory` no representan bibliotecas editables.
2. `ComponentRevision.ata` mezcla una clasificación del componente con sus metadatos de revisión. El adaptador CAD copia esa lista a cada variante de `SymbolDefinition`; fixtures CAD también llevan `ata` directamente.
3. Las variantes gráficas se proyectan con IDs derivados `${record.id}::L${level}` y un `variantId`; `availableSymbolVariants()` genera una salida por nivel disponible, usando `revision.symbol` como el nivel principal. `ComponentInstance` conserva `definitionId`, revisión/versionado y `symbolLevel`/`symbolVariantId`. Esto ofrece parte de la separación necesaria, pero no modela de manera independiente y estable cada representación en el repositorio.
4. Cada hoja/documento puede conservar `drawingLevel`, y la instancia guarda su nivel/variante. Sin embargo, `filterSymbolDefinitions()` exige que el nivel del stencil coincida con el `drawingLevel` activo. El árbol y los conteos ATA de `App.tsx` se derivan de ATA presentes en los símbolos; al navegar en modo ATA, el filtro excluye símbolos sin ese ATA. Son restricciones de visibilidad/inserción por la biblioteca del panel, aunque `addDefinition()` no vuelve a validar ATA/nivel.
5. El árbol ATA usa nombres codificados para algunos capítulos y un rótulo genérico para el resto. No existe un catálogo editable de capítulos ni una entidad de clasificación de proyectos, esquemas o hojas.
6. El editor de componentes presenta `Eléctricos` como categoría fija, mientras que la clasificación editable de una revisión es `family`, dominios y ATA. No existe administración de bibliotecas ni asociación múltiple símbolo-biblioteca.

## Decisión propuesta

Las bibliotecas, categorías, niveles gráficos y ATA serán metadatos de organización/consulta. No definirán compatibilidad física ni elegibilidad para colocar una instancia. Un plano podrá combinar representaciones de varios niveles; el nivel de proyecto/hoja seguirá siendo metadato descriptivo.

Modelo conceptual independiente:

- `SymbolDefinition`: identidad maestra estable, independiente de clasificación, ubicación de biblioteca y renderer.
- `ComponentRevision`: revisión de la definición maestra; conserva clasificación técnica y contenido versionado.
- `SymbolRepresentation`: identidad estable de una representación gráfica, asociada a una revisión y a un nivel opcional 1/2/3; puede señalar una representación reutilizada explícitamente. No obliga a crear los tres niveles.
- `Library`: biblioteca editable con ID estable, nombre y estado.
- `LibraryCategory`: categoría/subcategoría jerárquica con ID estable y `libraryId`.
- `LibraryMembership`: asociación independiente entre `symbolDefinitionId`, `libraryId` y categoría opcional. Una definición puede tener cero o muchas membresías; retirarla no elimina ni cambia la definición.
- `ComponentInstance`: identidad de uso en una hoja; fija `definitionId`, `revisionId` y, si se eligió, `representationId`/nivel. Las membresías y etiquetas ATA no reescriben la instancia ni sus terminales.
- `Project`, `Diagram` y `Sheet`: metadatos de documento con cero o varias etiquetas ATA. La clasificación ATA no es clave foránea obligatoria de sus símbolos.
- `AtaClassification`: etiqueta identificada por código y procedencia/nombre editable; puede asociarse a proyecto, diagrama o hoja. La aplicabilidad ATA de un componente, si se conserva, es un dato independiente y no una regla de admisión.

## Revisión explícita de ADR-003

ADR-003 mantiene decisiones válidas: los niveles son representaciones semánticas distintas y opcionales, una identidad puede asociarse con varios ATA, el editor consume revisiones y JointJS permanece renderer. Se proponen estas precisiones/revisiones:

- **Consecuencia que requiere cambio:** “La filtración CAD debe consultar `level` y `ata` de cada variante/revisión” deja los filtros como requisito del acceso al stencil. Debe reemplazarse por: filtros de nivel/ATA son controles de navegación opcionales; nunca filtran de forma implícita ni bloquean la colocación. Se podrá emitir advertencia informativa, sin impedirla.
- **Separación de identidad:** ATA y categoría no deben ser parte de la identidad maestra ni de la clave de la representación. Las etiquetas pueden cambiar sin generar otra definición; una revisión técnica puede mantener procedencia de clasificación sin convertirla en restricción.
- **Nivel documental:** se conserva como metadato, pero un selector no restringe los stencils ni fuerza conversión/cambio automático de representaciones existentes. El usuario elige la variante al insertar.
- **Datos de navegación:** nombres de bibliotecas/categorías/capítulos no se tratarán como catálogo completo ni como datos oficiales hasta que su contenido y procedencia sean mantenidos/verificados.

## Compatibilidad y transición no destructiva propuesta

1. Mantener el `ComponentRecord.id` actual como ID maestro en lecturas y en referencias ya guardadas; no crear nuevas definiciones por mover o asociar bibliotecas.
2. Leer catálogos existentes `schemaVersion: 1` mediante el lector actual y un adaptador de proyección. Interpretar `revision.ata` como metadato ATA legado de la definición/revisión; no inferir de él una membresía de biblioteca obligatoria.
3. Proyectar `revision.symbol` y `symbolVariants` como representaciones legadas. Sus niveles y `variantId` actuales deben conservarse. No cambiar `ComponentInstance.definitionId`, revisión, `symbolLevel`, `symbolVariantId`, puertos, geometría o conexiones al reorganizar bibliotecas o metadatos del documento.
4. Incorporar bibliotecas/membresías y clasificaciones documentales en campos/versiones aditivos, con IDs estables y validación. Mantener lectura del formato previo; no reescribir automáticamente `localStorage` ni catálogos JSON exportados. Una conversión futura deberá ser explícita, comprobable y reversible.
5. Antes de cualquier borrado futuro, resolver referencias de instancias y revisiones. En esta arquitectura, retirar una membresía o archivar una definición no elimina documentos, revisiones ni instancias.
6. En la integración CAD futura, reemplazar el filtro obligatorio por consulta de biblioteca opcional con opción “Todas”; presentar la lista completa cuando no haya filtro. El nivel general del documento no debe ser parámetro de elegibilidad de inserción. Seleccionar `representationId` es una elección de presentación por instancia.
7. Los cruces de nivel/ATA podrán producir advertencias informativas o reportes, nunca incompatibilidad técnica por sí mismos.

## Impacto y límites

Esta es una propuesta L1, no modifica comportamiento ni esquema. No se crean tablas, catálogos iniciales, pantallas ni reglas de migración ejecutables en este ADR. La persistencia actual sigue siendo `localStorage` por navegador/origen; la portabilidad JSON requiere exportar/importar y no queda resuelta por separar el modelo conceptual.

La clasificación técnica de aplicabilidad y la etiqueta organizativa ATA necesitan definiciones de dominio y procedencia separadas antes de implementar. No se declara validada la lista de bibliotecas/categorías solicitada ni se generan símbolos definitivos. No se tocó catálogo local ni documentos guardados.

## Verificación y reversión

La verificación de L1 consiste en contrastar este modelo con contratos y filtros actuales y ejecutar la suite/build/lint sin cambios funcionales. No hay rollback de datos porque no hay mutación de datos. Para retirar esta propuesta documental, eliminar únicamente este ADR y su entrada L1 del plan; conservar ADR-001–007 y todos los datos existentes.

## Revisión del usuario y autorización de L2 (2026-11-15)

El usuario aprobó iniciar la implementación L2 conforme a este modelo. Se confirma que biblioteca, nivel y ATA son metadatos organizativos y no reglas de compatibilidad o elegibilidad de inserción. L2.1 añade un registro local separado y validado, sin migrar el catálogo anterior ni crear membresías automáticas. La autorización no implica aceptación de LIB-01: la creación, renombrado, persistencia en Chrome y disponibilidad de los 12 componentes existentes requieren la prueba manual descrita en `REGISTRO_ACEPTACION_FUNCIONAL.md`. L2.2 y posteriores permanecen fuera de este incremento.
