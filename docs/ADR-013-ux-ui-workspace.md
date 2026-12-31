# ADR-013: Visión UX/UI del espacio de trabajo técnico

- **Estado:** propuesto (documentación de arquitectura visual; sin refactorizar todavía `App.tsx` / `App.css`).
- **Fecha:** 2026-12-30.
- **Alcance:** organización visual del editor CAD, biblioteca técnica, inspector contextual, modos de trabajo y hoja de ruta incremental.

## Principios de diseño

1. **Lienzo amplio y barra de estado compacta (estilo Protoflow):**
   - Priorizar el área de dibujo central con reglas milimétricas, cuadrícula configurable y barra de estado inferior compacta (hoja activa, nivel, zoom, proyecto y estado de validación).
2. **Biblioteca filtrable por atributos y vista previa previa a insertar (estilo Fusion/Eagle):**
   - Permitir filtrar símbolos por disciplina/familia, nivel de representación (`Nivel 1 · 2 · 3`), capítulo ATA y búsqueda textual, mostrando una vista previa vectorial antes de insertar en el lienzo.
3. **Inspector contextual derecho y lecturas inline en simulación (estilo Flux.ai):**
   - Panel derecho enfocado en la selección activa (`Propiedades`, `Información`, `Dispositivo compuesto`) y, en modo simulación futura, lecturas inline sobre el esquema sin alterar la geometría del plano.
4. **Separación por etapas/modos sobria en teal/azul (estilo Neodustria):**
   - Identificación visual clara de cada etapa sin ruido cromático ni elementos decorativos que compitan con la lectura técnica.

## Conmutador de tema planificado

- **Tema oscuro técnico:** orientado a sesiones prolongadas de diseño CAD.
- **Tema claro imprimible:** orientado a exportación, revisión documental y manuales técnicos.

## Separación de modos, niveles y clasificaciones

- **Tres modos independientes:** **Diseño · Simulación · Troubleshooting**. La simulación y el troubleshooting nunca reescriben el plano ni alteran el catálogo maestro.
- **Tres niveles de representación:** **Nivel 1** (diagrama de bloques), **Nivel 2** (esquema simplificado) y **Nivel 3** (esquema del sistema).
- **ATA** se reserva para documentación, aplicabilidad y sistemas de aeronave.
- **Dominios y familias** organizan la biblioteca genérica reutilizable de símbolos (traduciendo siempre *bus* como **barra**).

## Hoja de ruta incremental de UI

1. Consolidar la biblioteca paramétrica de relés Boeing WDM (`K2`, `R352`, `R276`) y su validación gráfica antes de ensamblar vistas compuestas en `App.tsx`.
2. Incorporar vista previa previa a la inserción y filtros por atributos en el panel izquierdo sin romper la persistencia JSON ni las pruebas existentes.
3. Añadir el conmutador de tema (oscuro técnico / claro imprimible) mediante variables CSS sin alterar la geometría SVG ni el netlist.
4. Habilitar lecturas inline en modo Simulación y Troubleshooting cuando exista motor ejecutable validado.
