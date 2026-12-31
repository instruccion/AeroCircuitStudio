# ADR-007: Estados operativos y representaciones gráficas

**Estado:** adoptado para el prototipo local de Estudio de Componentes
**Fecha:** 2026-11-14

## Contexto

Un componente puede tener muchas posiciones discretas o intermedias, y puede tener un rango de control continuo. La geometría, su clasificación funcional y el modelo de comportamiento deben permanecer separados. La biblioteca existente ya asociaba variantes SVG opcionales a identificadores de estado, pero no definía posiciones iniciales, transiciones, variables operacionales ni posiciones gráficas de terminales por representación.

## Decisiones

- `behavior.kind` describe el tipo de referencia de modelo (`logical`, `physical`, `unknown`). `behavior.operationalModel.functionalNature` clasifica activo/pasivo/desconocido y no reemplaza ni infiere el tipo del modelo.
- `operationalModel.positions` no tiene cardinalidad máxima. Una posición tiene ID estable, etiqueta, clase (`discrete`, `intermediate`, `continuous_reference`), indicador inicial y valor de referencia opcional.
- La geometría base queda en `revision.symbol`. Cada entrada de `revision.stateVariants` es una copia geométrica independiente vinculada a un ID de posición. Compartir geometría se hace mediante la acción explícita “Duplicar representación”; editar después una copia no edita su origen.
- Las transiciones registran origen/destino, modo (`directed`, `bidirectional`, `conditional`, `not_applicable`) y campos opcionales de comando y condición. El validador comprueba referencias y condición declarada, pero no ejecuta reglas.
- Variables de control, unidades, observables y límites continuos son datos declarativos. `interpolation: not_defined` evita presentar geometría interpolada cuando no existe una regla definida. El laboratorio permite previsualizar origen y destino como pasos completos; conserva el fundido SVG como opción demostrativa, no como movimiento físico ni simulación temporal.
- `SymbolDefinition.portPositions` contiene coordenadas visuales por representación. Las definiciones maestras de puertos conservan sus IDs, dominios y funciones; el cableado y las conexiones de laboratorio continúan usando los IDs de terminal.
- El esquema JSON v1 acepta opcionalmente `behavior.operationalModel`; las revisiones antiguas continúan cargando con posiciones derivadas de `behavior.states`.

## Consecuencias y límites

- Las variantes no actualizan las demás automáticamente. Las posiciones intermedias pueden ser geometrías de referencia distintas, sin suponer continuidad matemática.
- El laboratorio permite seleccionar representaciones y previsualizar una transición declarada con opacidad SVG. No evalúa condiciones, variables, posición continua ni tiempo de actuación.
- No se crean estados aeronáuticos por defecto ni se asignan valores/unidades técnicos. La primera posición que se agrega se marca inicial; el usuario puede cambiarla explícitamente.
- El editor de geometría sigue limitado a las capacidades de edición vectorial documentadas en `GUIA-EDICION-GRAFICA.md`.
- La gestión se expone ahora como pestaña principal **Estados y posiciones** y como botón sobre el lienzo. El borrado requiere confirmación y limpia referencias de transición y variante de ese estado. La geometría de las demás posiciones no cambia.
- `command` es opcional en JSON para que catálogos v1 ya guardados sin ese campo sigan siendo válidos; nuevas transiciones pueden declararlo. No se interpreta ni ejecuta.

## Verificación

Las pruebas cubren posiciones de cardinalidad variable, estado inicial único, transiciones directas/reversibles/condicionadas, validación de referencias, snapshot de laboratorio y posición visual de puertos con IDs estables. El cambio requiere validación visual final en Chrome; las pruebas DOM no prueban los gestos de usuario.
