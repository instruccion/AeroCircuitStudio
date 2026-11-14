# Arquitectura de referencia — AeroCircuit Studio

## Ejes del producto
1. **CAD similar a Visio:** biblioteca de stencils a la izquierda, lienzo técnico central, inspector de propiedades a la derecha, cinta/barra de herramientas arriba, pestañas de hojas abajo.
2. **Biblioteca inteligente, propietaria de sus definiciones:** tipo genérico, variante gráfica SVG, interfaces tipadas, parámetros, comportamiento, fallas, documentación, validación y revisiones. El editor CAD y los motores consumen definiciones versionadas sin ser propietarios.
3. **Importación de planos:** imagen/PDF como capa de fondo, extracción si vectorial, propuestas de detección, asignación manual o asistida de componentes, revisión de conectividad.
4. **Simulación:** modelo semántico independiente de la presentación; ejecutores lógicos y físicos separados, coordinación de dominio, instrumentación, escenarios y pruebas de referencia.
5. **Configuración aeronáutica:** ATA -> aeronave -> variante -> sistema -> instancia/componente y revisión documental; permitir reutilización de modelos genéricos.

## Modelo de datos mínimo (conceptual)
- Project {id, title, schemaVersion, aircraftProfileId?, sheets[]}
- Sheet {id, name, pageSize, elements[], wires[], backgroundRef?, crossReferences[]}
- SymbolDefinition {id, name, category, svg, ports[], graphicVariants[], source?, validationStatus}
- ComponentInstance {id, definitionId, x, y, rotation, mirror, tag, propertyOverrides, bindings?}
- PortDefinition {id, domain, direction?, electricalPin?, units?, connectRules}
- ComponentDefinition / ComponentRevision {identity, classification, domains[], ATA[], symbol, ports[], parameters[], behaviorRef, failures[], applicability[], validation, lifecycle}; JSON local detrás de `ComponentRepository`.
- ComponentPort {id, localPosition, domain, interfaceId, role, direction, causality, referenceConvention, variables, constraints, multiplicity, validation}.
- Wire {id, sheetId, segmentPoints[], endpointA, endpointB, domain, netId?}
- Junction {id, x, y, domain, netId}; Crossing {x,y,connected:false}
- ModelDefinition {id, version, requiredParameters[], behaviorType, behaviorRef, validationStatus}
- SourceEvidence {documentId, page, region?, reviewer?, confidence?, note?}

**Nunca** derivar conectividad únicamente de proximidad pixelaria en el lienzo. Para conexiones entre hojas usar referencias con identidad verificable. Los contactos múltiples de un relé y su bobina pueden estar en regiones/hojas diferentes y compartir `deviceId`.

El validador de interfaces informa compatibilidad topológica declarada; no certifica seguridad ni comportamiento operacional. Cada instancia CAD fija la revisión y conserva la geometría/puertos de esa revisión para que cambios futuros del catálogo no modifiquen planos existentes.

## Interfaz mínima v1
- Navegación: Proyecto / hojas / biblioteca / buscar.
- Panel izquierdo: búsqueda y categorías, stencils con miniatura SVG.
- Lienzo: cuadrícula configurable, zoom, pan, snap, arrastrar, seleccionar, mover, rotar, conexión terminal-terminal, ruta ortogonal, cruce sin unión, unión explícita.
- Panel derecho: ficha del elemento seleccionado con identificador, clase y puertos.
- Barra superior: Nuevo, Abrir, Guardar, Deshacer, Rehacer, Insertar, Vista; modo Diseño/Simulación claramente identificable.
- Estado: contador de elementos, zoom, validaciones pendientes, alertas de conexiones incompatibles.

## Prioridades de implementación
**Hito 0:** inspeccionar referencia y comparar React Flow vs JointJS Community con el mismo mini-esquema.
**Hito 1:** editor CAD con 6 símbolos genéricos y conexiones reales guardables; sin física ni importación automática.
**Hito 2:** catálogo versionado con revisión humana, ingestión de manual de simbología y panel de atributos.
**Hito 3:** colocar PDF/imagen como fondo y reconstruir un recorte de esquema, enlazando regiones originales.
**Hito 4:** motor lógico ATA 24 elemental con pruebas; extender a dinámica física cuando exista validación.
**Hito 5:** ATA 29/36 multidominio, instrumentos y troubleshooting; después expandir ATA.

## Criterios de aceptación del hito 1
1. Crear un proyecto nuevo y dos hojas.
2. Arrastrar un símbolo de fuente, interruptor, relé, lámpara, masa y conector.
3. Cablear puertos con segmentos ortogonales y mostrar un cruce sin unión y una unión explícita.
4. Mover y rotar los símbolos y que las conexiones queden adheridas a los puertos correctos.
5. Guardar JSON y reabrir conservando IDs, geometría, páginas y topología.
6. Deshacer/rehacer una operación sin romper la netlist.
7. Validar incompatibilidades de puertos y conexiones sueltas.
8. Mostrar estados descriptivos, pero NO afirmar simulación física.

## Ingestión del material de simbología
- Fuente `Simbología SBA MANUAL 2014.ppt` (222 láminas en conversión a PPTX), `TABLAS DE LA VERDAD.pptx`, `Códigos de colores de 4 y 5 bandas.docx`, `Códigos de colores.docx`.
- Presentación principal: conductores, conectores, protección, resistencias, condensadores, inductores, switches, relés, semiconductores, compuertas lógicas y elementos mecánicos, entre otros.
- Preparar un inventario por página con `source_document`, `slide_number`, `proposed_label`, `confidence`, `review_status`. Las láminas gráficas no se consideran interpretadas automáticamente.
- No copiar ni redistribuir en repositorios públicos documentación de terceros sin permiso.

## Decisión tecnológica pendiente
Prueba técnica comparativa entre React Flow (MIT) y JointJS Community (MPL-2.0). Valorar: SVG de 6 puertos, red ortogonal, cruces/saltos, propiedades, múltiples páginas, 1000 elementos de prueba, uso offline, licencia; escribir ADR con decisión y concesiones.
