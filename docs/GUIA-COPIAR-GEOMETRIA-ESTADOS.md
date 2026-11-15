# Comprobación manual: copiar geometría entre estados

Esta comprobación usa una copia local de un componente genérico. No modifica el componente de origen y no publica símbolos aeronáuticos.

## Inicio en Windows

1. Abre PowerShell y ejecuta:

   ```powershell
   Set-Location C:\wamp64\www\AeroCircuitStudio\app
   npm run dev
   ```

2. Abre en Chrome la dirección `Local` impresa por Vite.
3. En la biblioteca selecciona **Fuente DC genérica** y pulsa **Duplicar** en la barra superior. Trabaja sobre el nuevo borrador.

## Copia base → Reposo

1. Selecciona la representación **Geometría base** y haz clic en el lienzo para darle foco.
2. Pulsa **Ctrl+A** y **Ctrl+C**. La geometría se copia al portapapeles vectorial interno.
3. Abre **Estados y posiciones** y crea **Reposo**.
4. Regresa al lienzo de Reposo. Pulsa **Pegar** o haz foco en el lienzo y usa **Ctrl+V**.
5. Comprueba que las líneas y el resto de geometría aparecen en las mismas coordenadas. La barra de selección informa cuántas figuras quedan seleccionadas.

## Duplicar y editar independientemente

1. Vuelve a **Estados y posiciones**. En Reposo escribe **Accionado** en “Duplicar desde esta representación” y pulsa **Duplicar estado desde esta geometría**.
2. En el lienzo Accionado selecciona una línea o subtrazado y arrástralo. Si una figura está detrás de otra, haz clic sobre su trazo visible.
3. Selecciona Reposo en las miniaturas. Comprueba que su geometría conserva la posición anterior.

## Cortar, pegar y deshacer

1. En Accionado selecciona una primitiva o subtrazado y pulsa **Ctrl+X**.
2. Pulsa **Ctrl+V**; debe reaparecer en su posición original con un nuevo ID gráfico.
3. Pulsa **Ctrl+Z** para quitar el pegado y **Ctrl+Y** para restaurarlo. **Ctrl+Shift+Z** también rehace.
4. **Ctrl+D** duplica la selección con un desplazamiento visual de 5 unidades. **Ctrl+A** selecciona toda la geometría visible, no los terminales.

## Copiar desde otra representación

1. Con un estado distinto de la base activo, abre “Copiar geometría desde…” y elige la base u otro estado.
2. Elige **Reemplazar geometría actual** o **Agregar geometría copiada**.
3. Pulsa **Copiar geometría desde…**, revisa el resumen y pulsa **Confirmar copia**. **Cancelar** deja la geometría como estaba.
4. Confirma que el lienzo y la miniatura del estado se actualizan.

## Guardar y comprobar terminales

1. En **Terminales**, anota los IDs de los puertos antes de editar estados.
2. Cambia entre Geometría base, Reposo y Accionado. Los IDs semánticos deben ser los mismos; cada representación puede guardar posiciones visuales distintas.
3. Pulsa **Guardar**, recarga la página y selecciona el borrador duplicado en la biblioteca. Comprueba miniaturas y geometrías.

## Alcance conocido

- Los atajos se procesan cuando el lienzo SVG tiene el foco; no interceptan campos de texto.
- El portapapeles es interno a la aplicación. No se integra con el portapapeles SVG de otras aplicaciones.
- El pegado de una selección conserva sus coordenadas por defecto. **Ctrl+D** usa un desplazamiento visual fijo de 5 unidades.
- Los terminales no se copian, cortan ni duplican como primitivas. Sus IDs semánticos permanecen en el componente.
- Copiar/reemplazar/añadir geometría no implementa relaciones físicas ni partes móviles. La clasificación fija/móvil y cualquier animación mecánica quedan pendientes.
- La aceptación definitiva requiere que el usuario recorra estos pasos en Chrome.
