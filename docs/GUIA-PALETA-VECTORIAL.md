# Guía de validación manual — Paleta vectorial

Usa un componente genérico de laboratorio o un borrador aislado; no guardes cambios en un símbolo del catálogo validado.

1. Abre Estudio de Componentes y selecciona el borrador de ensayo.
2. En la paleta, elige **Cuadrado** y arrastra sobre el lienzo.
3. Selecciona **Editar vértices** y comprueba los tiradores de esquina. La primitiva rectangular se mantiene sin conversión hasta pulsar **Convertir a ruta editable**.
4. Arrastra un nodo; confirma que solo cambia esa figura. Usa X/Y y ancho/alto en Propiedades.
5. Pulsa un lado para resaltarlo y elige **Eliminar lado seleccionado**. Un polígono cerrado debe quedar como ruta abierta; una polilínea abierta se divide si quedan tramos con al menos dos puntos.
6. Dibuja un círculo y ajusta diámetro con tirador o Alto/Ancho. Cambia contorno, relleno y espesor en el inspector.
7. Dibuja triángulo, polígono, polilínea y curva Bézier; la Bézier es una aproximación vectorial por segmentos, sin manejadores cúbicos en esta versión.
8. Selecciona varias figuras con Ctrl+clic o área y usa Agrupar, Copiar/Pegar y Deshacer/Rehacer.
9. Cambia a otro estado gráfico y pega la geometría; vuelve al primero para confirmar independencia y terminales sin cambios.
10. Guarda/recupera el borrador y exporta la representación SVG para revisar cierre, puntos y estilos.

La validación automatizada no sustituye esta comprobación en Chrome. Anota los fallos y no promuevas el componente genérico al catálogo publicado.
