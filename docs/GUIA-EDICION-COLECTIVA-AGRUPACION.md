# Guía Chrome — edición colectiva y agrupación de Fuente DC

## Preparación segura

1. Inicia la aplicación desde `C:\wamp64\www\AeroCircuitStudio\app` con `npm run dev -- --host 127.0.0.1` y abre la URL local que indique Vite.
2. Entra en **Biblioteca → Estudio de Componentes** y selecciona **Fuente DC genérica**.
3. Pulsa **Duplicar**. Renombra la copia como `DEMO — NO VALIDADO — Fuente DC agrupación`. Las acciones de dibujo se hacen sobre esta copia borrador; la definición maestra se conserva.
4. Guarda la copia en el catálogo local. No modifiques ni guardes cambios sobre el registro maestro.
5. Abre la pestaña **Símbolo** y deja **Geometría base** seleccionada.

## Selección y estilos colectivos

1. Elige **Seleccionar / mover** y arrastra un rectángulo que cubra la fuente completa.
2. Confirma que se indican **6 objetos seleccionados** y que resaltan las líneas, los signos y el círculo central.
3. En **Trazo de la selección**, cambia Color a azul (`#0000ff`). Confirma que todas las figuras cambian.
4. Cambia Espesor a `3`. Confirma el grosor en todos los trazos.
5. Si el panel informa **Mixto**, el valor mostrado es el del primer objeto seleccionado; la edición aplica el nuevo valor a toda la selección y conserva sus otras propiedades.

## Agrupar, transformar y desagrupar

1. Pulsa **Agrupar**. Debe quedar seleccionado un grupo que contiene los seis subtrazados.
2. Arrastra una figura del grupo. Comprueba que el símbolo se mueve completo.
3. En propiedades del grupo, deja **Escala proporcional** activada y reduce el ancho a la mitad del valor original.
4. Cambia el color del grupo otra vez; los seis trazos deben reflejarlo.
5. Pulsa **Desagrupar**. Comprueba que los seis subtrazados siguen presentes en la posición y escala transformadas, con su estilo.
6. Usa **Deshacer** y **Rehacer** para verificar que desagrupar restaura y vuelve a aplicar la estructura del grupo.

## Persistencia y SVG

1. Pulsa **Guardar** para guardar el borrador duplicado en el catálogo local.
2. Recarga la página. Reabre la copia de prueba y verifica las seis figuras, estilos y grupo/desagrupación.
3. Vuelve al editor CAD, inserta la copia `DEMO — NO VALIDADO` desde la biblioteca y pulsa **Exportar SVG**.
4. Abre el SVG descargado en Chrome o en un editor de texto: sus partes deben conservar color, espesor y transformaciones vectoriales. La Fuente DC maestra debe continuar sin cambios.

Si algún paso no coincide, anota el paso y adjunta una captura antes de seguir modificando la copia.
