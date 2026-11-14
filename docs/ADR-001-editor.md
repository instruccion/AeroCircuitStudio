# ADR-001: base del editor de esquemáticos

- **Estado:** decisión provisional para prototipo; no validada por spike ejecutable.
- **Fecha:** 2026-11-14.
- **Contexto:** Hito 0 de AeroCircuit Studio. Se requiere experiencia CAD técnica, símbolos SVG, puertos persistentes, cableado ortogonal, cruces y uniones distintos, varias hojas y separación entre geometría, conectividad y futuros modelos.

## Inventario y alcance de evidencia

El repositorio inspeccionado contiene `AGENTS.md`, `docs/ARQUITECTURA.md` y `prompts/01_INICIO_CODEX.md`. No hay prototipo, `package.json`, dependencias ni archivos de referencia gráfica inventariados. La carpeta no contiene metadatos Git (`git status` respondió `fatal: not a git repository`). No se modificó ni eliminó ningún dato previo.

Esta decisión es un análisis documental de fuentes primarias oficiales consultadas el 2026-11-14. No se instalaron bibliotecas ni se ejecutó el mini circuito en navegador. Por tanto, los criterios de interacción y movimiento indicados abajo son capacidades descritas por los proveedores más una valoración de arquitectura; no son resultados medidos del spike.

## Candidatos

| Criterio | React Flow (`@xyflow/react`) | JointJS Community (`@joint/core`) |
|---|---|---|
| Licencia | MIT según el manifiesto oficial del paquete. | MPL-2.0 para JointJS Community; conservar avisos y cumplir MPL al distribuir código fuente cubierto o sus modificaciones. JointJS+ es producto comercial separado. |
| Elementos SVG propios | Nodos React personalizados y aristas SVG personalizadas. Encaja bien con una UI React y deja libre el diseño esquemático. | Elementos con markup SVG/atributos, puertos, grupos y formas personalizadas; modelo de diagramación más especializado. |
| Puertos | `Handle` con IDs únicos y posiciones configurables. Validación de conexión puede personalizarse. | Puertos identificados, agrupados y colocados por elemento; la API documenta magnetismo, conexión a puerto y restricciones de conexión. |
| Trazado ortogonal | Incluye aristas `step` y `smoothstep`; rutas especiales/controladas requieren arista custom. Su catálogo documentado no equivale a un router de obstáculos Manhattan. | Incluye `orthogonal`, `rightAngle` y router inteligente `manhattan`; permite combinar router y conector, por ejemplo `jumpover`. |
| Movimiento y terminales | Las aristas referencian nodo y handle; el grafo mantiene el anclaje al mover el nodo. Hay que comprobar el caso de terminales SVG transformados y handles dinámicos. | Enlaces referencian extremos/puertos de elementos; la ruta se calcula respecto de los extremos. Hay que comprobar extremos, giro, etiquetas y estabilidad del router al mover. |
| Unión explícita/cruce sin unión | Debe añadirse un modelo topológico propio y representar la unión como objeto/identidad; el cruce visual no debe inferir conectividad. | La geometría de links y el conector `jumpover` ayudan a representar rutas, pero no definen por sí mismos la netlist. Unión/cruce y sus invariantes deben modelarse explícitamente. |
| Varias hojas | No es una función CAD de primera clase; mantener una colección de hojas y montar el grafo de la hoja activa. | Graph/Paper por hoja es una organización natural, pero el proyecto, selector, referencias y persistencia multihoja son aplicación propia. |
| Biblioteca/inspector/undo | Paneles y catálogo se construyen con React; no asumir capacidades CAD suministradas por la librería. | Community contiene núcleo gráfico; catálogo, inspector y experiencia completa se construyen en la aplicación. La lista oficial de funciones distingue extensiones JointJS+ para varias herramientas. |
| Riesgo principal | Mayor cantidad de infraestructura CAD/topológica que implementar y mantener. | MPL requiere seguimiento de avisos y archivos modificados cubiertos; comprobar integración/compatibilidad de versiones y límites Community frente a +. |

## Mini circuito de comparación

El prototipo de evaluación debe dibujar seis símbolos SVG genéricos originales (fuente, interruptor, relé, lámpara, masa y conector), con puertos identificados y dominios/tipos de puerto de prueba declarados como fixtures de software, no como parámetros aeronáuticos. Debe incluir:

1. Ruta ortogonal entre puertos identificados.
2. Un cruce de rutas cuya topología siga siendo dos nets distintos.
3. Una unión explícita con entidad/ID de junction y net resultante.
4. Movimiento y rotación de un símbolo conectado: los endpoints permanecen asociados al mismo ID de puerto; registrar cambios de coordenadas y rutas.
5. Una incompatibilidad de puertos rechazada por el validador semántico, sin depender del dibujo.

Comparar para ambos candidatos: comportamiento de anclaje tras mover/rotar, colisiones/re-ruteo, cruces, selección de enlaces, estabilidad de IDs, serialización, rendimiento con fixture reproducible y complejidad del código propio. Solo usar SVGs geométricos originales de prueba; no copiar símbolos de manuales.

## Decisión

Elegir **JointJS Community como candidato para el prototipo de Hito 1**, de forma provisional. Sus puertos nativos y routers ortogonales/Manhattan se alinean directamente con el problema de diagramación técnica. La elección reduce la cantidad inicial de infraestructura de enrutamiento, aunque no resuelve el modelo de red eléctrica ni la semántica aeronáutica. React Flow queda como alternativa si la integración declarativa con React y la MIT resultan más valiosas tras medir la implementación real.

La decisión se confirma solo cuando el mini circuito complete las pruebas de movimiento, cruce, junction y round-trip de datos. Si la licencia MPL no es aceptable para el modo de distribución previsto, evaluar React Flow con router/semántica implementados por la aplicación.

## Límites y trabajo propio

- Mantener tres modelos separados: documento geométrico, topología/netlist validada y, en hitos futuros, modelos ejecutables. Un enlace dibujado no implica automáticamente conexión válida.
- Definir tipos de puertos, dominios, direcciones, reglas de compatibilidad, conectores explícitos, cruces no conectados, nets, validación e identidad estable en TypeScript estricto.
- Desarrollar el shell CAD (biblioteca, hojas, inspector, rejilla, selección, zoom, comandos, guardado, undo/redo), que ninguno entrega como una aplicación completa de AeroCircuit.
- Probar transformaciones de terminales al rotar/mover; topología al crear/mover/borrar junction; actualización determinista de rutas y serialización versionada.
- No implementar física, reconocimiento de planos ni parámetros aeronáuticos en esta fase.

## Fuentes primarias

- [Licencia oficial JointJS](https://www.jointjs.com/license) — Community MPL-2.0 y separación respecto de JointJS+.
- [Repositorio oficial JointJS y licencia](https://github.com/clientIO/joint/blob/master/LICENSE).
- [Puertos JointJS](https://docs.jointjs.com/learn/features/ports/).
- [Rutas y conectores JointJS](https://docs.jointjs.com/4.1/learn/features/diagram-basics/links/).
- [Licencia del paquete oficial React Flow](https://github.com/xyflow/xyflow/blob/main/packages/react/package.json) — MIT.
- [Handles React Flow](https://reactflow.dev/learn/customization/handles).
- [Tipos de arista React Flow](https://reactflow.dev/api-reference/types/edge).
- [Aristas personalizadas React Flow](https://reactflow.dev/examples/edges/custom-edges).

## Implementación de Fase 1 (2026-11-14)

Se creó `app/` con React + TypeScript + Vite y se instaló `@joint/core` 4.3.4 (MPL-2.0), fijado en el lockfile. La licencia del paquete y el aviso oficial de JointJS Community se revisaron antes de instalar. La aplicación usa el núcleo Community, sin JointJS+.

El prototipo ya ejerce el lienzo SVG, seis símbolos propios, puertos, router Manhattan, movimiento/rotación y persistencia local. La topología se guarda separada del gráfico en `connections`; `deriveNetworks` consulta solo IDs de terminal/unión y no coordenadas ni cruces visuales. Las pruebas automatizadas verifican estas invariantes. La comparación práctica contra React Flow, revisión visual en navegador y pruebas de interacción end-to-end quedan pendientes porque el host local de Chrome DevTools no aceptó una segunda conexión y no se cerró la sesión activa del usuario. Por esta razón, la decisión sigue siendo provisional.
