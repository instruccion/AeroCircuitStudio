# Guía manual: edición gráfica de un símbolo genérico

Usar solo un borrador genérico. No seleccionar ni modificar una definición aeronáutica validada.

## Inicio

```powershell
Set-Location C:\wamp64\www\AeroCircuitStudio\app
npm run dev
```

Abrir la URL local que informe Vite. Dentro de AeroCircuit Studio, entrar a **Biblioteca → Estudio de Componentes** y pulsar **Crear componente**.

## Prueba con ratón

1. En la cinta del lienzo, seleccionar **Línea**. Mantener botón izquierdo y arrastrar de un extremo al otro; soltar. La previsualización turquesa debe convertirse en una línea seleccionable.
2. Cambiar a **Seleccionar / mover**. Arrastrar la línea. El objeto seleccionado cambia a naranja; sus coordenadas aparecen en **Propiedades de selección**. En una ruta importada con varios comandos `M`, cada subtrazado se selecciona por separado y su ID aparece en el panel.
3. Arrastrar los dos tiradores naranjas de la línea para cambiar los extremos. El tirador en cada extremo mueve ese extremo.
4. Seleccionar **Círculo**, dibujar por arrastre y mover el tirador circular del borde derecho para redimensionar. Seleccionar **Rectángulo**, dibujar por arrastre y ajustar sus tiradores de esquina.
5. Seleccionar **＋ Terminal** y hacer clic para colocar un puerto. Los puertos se nombran automáticamente `P1`, `P2`, etc. Arrastrar el punto verde/azul: cambia su ubicación, no su ID. Abrir la pestaña **Terminales** a la derecha para editar etiqueta, posición numérica, dominio, interfaz, rol, dirección y restricciones.
6. Para seleccionar varios objetos, mantener Ctrl (o Cmd en macOS) mientras se pulsa cada figura en **Seleccionar / mover**; arrastrar una seleccionada mueve el grupo. Usar **Duplicar** o **Eliminar** para la selección.
7. En **Ajuste fino**, elegir paso **0,1**, **1** o **5**. Usar flechas del panel o las teclas de cursor con el lienzo enfocado. Los campos X/Y y las flechas no fuerzan el paso de cuadrícula; el checkbox de ajuste afecta los gestos de ratón. En **Trazo**, cambiar espesor, color, tipo, extremos o uniones. Sin selección, el cambio define el estilo inicial para nuevas primitivas.
8. Seleccionar un subtrazado lineal: aparecen nodos editables. Arrastrar el tramo entre dos nodos para mover solo ese segmento y sus extremos; arrastrar un nodo para cambiar ese vértice. Si la ruta incluye curvas, arcos o cierres `Z`, se conserva el `d` y se permite mover el subtrazado completo; el panel explica que sus nodos no son editables de forma segura.
9. Usar **Deshacer / Rehacer** para revisar ediciones; hacer pan con botón central o Shift + arrastre. Los botones −/+ controlan zoom. Guardar el borrador y abrirlo de nuevo; revisar que conserve `d`, IDs, offsets y estilos. La previsualización de biblioteca y las instancias CAD consumen esas mismas partes y estilos.
10. En la pestaña **Comportamiento**, escribir estados de ensayo, por ejemplo `reposo, ensayo`. Cambiar **Representación** a `ensayo`, dibujar y volver a base: la forma debe aparecer solo en la variante. Los cambios se guardan en la representación actualmente seleccionada.
11. Abrir el Laboratorio y pulsar **Guardar ensayo** para persistir sin modificar el catálogo maestro.

## Límites conocidos

- El `d` original se segmenta en cada comando `M/m`. Se mantiene intacto como fuente mientras se guarda una lista de subtrazados editados por ID. Si una ruta no puede dividirse, queda como una figura atómica con edición textual validada; no se descompone silenciosamente.
- Los nodos se habilitan solo para sintaxis lineal abierta `M/L/H/V`. Curvas Bézier, arcos y rutas cerradas se pueden mover como subtrazado, pero no editar sus nodos. Los grupos SVG no tienen todavía identidad/granularidad propia ni flujo de doble clic/Escape.
- Se implementan primitivas de línea, rectángulo y círculo con movimiento, extremos/tamaño, selección Ctrl/Cmd, terminales, paso fino, coordenadas, trazo por objeto, duplicación, eliminación, undo/redo, zoom y pan. Polilíneas preservadas tienen tiradores inicial/final; reflexión y rotación gráficas, clipboard, primitivas de arco/polígono y Bézier permanecen pendientes.
- Las pruebas DOM con eventos pointer y round-trip de datos no sustituyen el ratón de Chrome. La validación manual del usuario sigue pendiente; completar esta guía antes de iniciar símbolos aeronáuticos.
