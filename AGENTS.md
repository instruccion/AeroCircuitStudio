# AeroCircuit Studio — Instrucciones obligatorias para Codex

## Objetivo
Construir localmente en Windows un editor de esquemáticos aeronáuticos comparable en experiencia CAD a Microsoft Visio, pero con componentes inteligentes, importación asistida, simulación multidominio y troubleshooting. No es un editor de diagramas de flujo.

## Reglas innegociables
1. Priorizar representación técnica fiel: símbolos SVG, terminales, conexiones, cruces y uniones explícitas, varias hojas, referencias cruzadas.
2. Mantener separados: (a) dibujo/geométrico, (b) semántica y netlist, (c) modelos ejecutables. Una línea dibujada no equivale automáticamente a una conexión válida.
3. No inventar comportamiento aeronáutico, límites, números de parte, cableado ni datos de fabricante. Marcar `unknown` o `unvalidated` hasta disponer de fuentes y revisión.
4. No afirmar que PDF/imagen se convierte automáticamente en modelo seguro. Reconstrucción asistida con revisión humana y trazabilidad a página y región fuente.
5. No representar continuidad, corriente, presión, caudal o movimiento como cálculo físico si solo existe una simulación lógica ilustrativa. Rotularla claramente.
6. No conectar puertos de diferentes dominios sin un componente de conversión explícito. Dominios: electrical_power, electrical_signal, hydraulic, pneumatic, mechanical, thermal, data.
7. No duplicar lógica por ATA. Biblioteca genérica reutilizable + perfiles de aeronave/versiones/aplicabilidad.
8. No usar código ni activos de licencia no compatible ni copiar íntegramente símbolos desde documentación restringida. El manual entregado es referencia para revisión, no autorización de redistribución.
9. No borrar datos del usuario, modificar carpetas externas ni hacer deploy, push o commit sin aprobación.
10. Antes de alterar dependencias o ejecutar comandos destructivos, informar y solicitar aprobación. Documentar cambios mínimos y pruebas.
11. La aplicación y su documentación deben estar en español; identifiers/code pueden estar en inglés.
12. Mantener modo Diseño, Simulación y Troubleshooting separados; la simulación no debe reescribir el plano.

## Stack sugerido, pendiente de spike comparativo
React + TypeScript + Vite; SVG para símbolos; evaluar React Flow y JointJS Community con criterios técnicos y licencias. Motor futuro Python + FastAPI, cálculos por dominio y evaluación de FMI/OpenModelica. Persistencia local inicial JSON tipado; SQLite en etapa posterior.

## Flujo de trabajo de Codex
- Leer este AGENTS.md y docs/ARQUITECTURA.md antes de modificar nada.
- Comenzar por un inventario del repositorio y de los archivos de referencia disponibles.
- Proponer una sola tarea pequeña con criterios de aceptación; implementar, probar y documentar resultados.
- Ejecutar pruebas y registrar comandos/resultados; no inventar pruebas no ejecutadas.
- Al terminar: resumen de archivos cambiados, decisiones, riesgos, asuntos sin resolver y siguiente hito.

## Calidad exigida
- TypeScript strict, tipos estables y validación de archivos importados.
- Pruebas de compatibilidad de puertos, cruces vs uniones, mover figura preservando terminales, serialización/deserialización, undo/redo.
- Controles de accesibilidad y zoom, soporte para resoluciones de escritorio y tablet en fase posterior.
- Para seguridad: sanitizar SVG/entradas, protegerse de scripts al importar documentos, no ejecutar código contenido en SVG/PDF.
