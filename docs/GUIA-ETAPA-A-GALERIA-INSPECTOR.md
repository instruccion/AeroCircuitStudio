# Validación manual — Etapa A del diseñador vectorial

Esta etapa reorganiza el diseñador en una galería de formas, superficie SVG e inspector contextual. La ficha técnica maestra sigue siendo independiente. Realiza la prueba sobre un borrador o componente de laboratorio; no uses una definición publicada.

## Recorrido en Chrome

1. Inicia desde `app` con `npm run dev` y abre la dirección local que muestra Vite.
2. Abre **Biblioteca → Estudio de Componentes** y selecciona un borrador genérico.
3. En la galería **Biblioteca de formas**, fija **Lados** en `5` y arrastra **Polígono regular** al lienzo. Debe aparecer seleccionado y con cinco lados.
4. En el inspector derecho **Propiedades del objeto**, modifica **Ancho** y **Alto**. Confirma que cambia la figura en el lienzo. Cambia el número de lados para comprobar la edición posterior del polígono regular.
5. Arrastra **Línea** al lienzo o selecciónala y dibuja con clic y arrastre.
6. En **Segmentos y extremos**, cambia el **Marcador final** a flecha, el **Trazo** a discontinuo, la **Longitud del segmento** a `9` y la **Separación** a `2`. El lienzo debe mostrar flecha y patrón `9 2`.
7. Cambia **Color**, **Espesor**, **Extremos** y **Uniones** desde el inspector. Confirma cada cambio en el objeto seleccionado.
8. Pulsa **Guardar** en la ficha del componente. Cambia a otro componente o cierra y reabre el borrador; las primitivas y sus estilos deben seguir presentes.
9. Pulsa **Exportar SVG** y abre el archivo exportado. El dibujo debe conservar trazo y marcadores y no incluir cuadrícula ni controles de edición.
10. Usa **Deshacer/Rehacer** después de editar un estilo y confirma que restaura ambos estados.

## Límites de esta etapa

- Etapa A no implementa guías inteligentes, snapping a objetos, alineación, distribución ni orden de apilamiento; quedan para etapas posteriores.
- La herramienta llamada **Curva Bézier** sigue siendo una polilínea aproximada y no ofrece manejadores cúbicos.
- La paleta ofrece selección de herramienta y arrastre de las formas básicas, polígono regular y línea; polilínea y curva se dibujan con su modo de herramienta.
- El número de lados es configurable para polígonos regulares; el triángulo se ofrece como forma básica fija.
- No se realizó validación manual en Chrome desde este entorno. Registra cualquier diferencia observada antes de aceptar la etapa.
