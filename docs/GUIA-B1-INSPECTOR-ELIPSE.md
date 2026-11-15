# Validación manual en Chrome — B1

Prueba únicamente con un componente borrador genérico. No edites una definición publicada ni marques sus parámetros como validados.

1. Abre `app` con `npm run dev`, entra en **Estudio de Componentes** y pulsa **Crear componente**. En **Símbolo**, crea un círculo arrastrando desde la galería.
2. Confirma que el inspector derecho indica **Círculo** y expone **Mantener proporción**, **Diámetro**, **Radio X**, **Radio Y**, posición y trazo.
3. Desmarca **Mantener proporción**. Cambia **Ancho** a `24` y **Alto** a `12`. Debe aparecer una elipse y seguir mostrando el mismo ID gráfico.
4. Cambia color de contorno y espesor. Verifica el cambio visual inmediato.
5. Desde la galería, establece 5 lados y arrastra **Polígono regular**. Selecciónalo; modifica los lados a 7, cambia rotación y relleno desde el inspector.
6. Selecciona el óvalo y pulsa **Eliminar**. Usa **Deshacer** para recuperarlo. Vuelve a seleccionarlo y pulsa `Supr`; usa **Deshacer** otra vez.
7. Pulsa **Guardar** en el Estudio. Selecciona otra definición y vuelve al borrador recién creado. Comprueba que el óvalo, el polígono, los lados, rotación y estilos se recuperaron.
8. Verifica que las definiciones genéricas originales no cambiaron. La operación de guardar debe crear/actualizar solo el borrador que estás editando.

## Resultado que debes comunicar

Indica si cada paso funcionó en Chrome y anota cualquier diferencia. Las pruebas DOM no sustituyen este recorrido real. Si el navegador no conserva la selección al usar `Supr`, haz clic primero en la figura para dar foco al lienzo.

## Alcance pendiente

Este incremento no incorpora edición de lados con Shift+clic, calibración del imán, guías, alineación/distribución ni orden de apilamiento. Esas tareas corresponden a B2, B3 y B4 y quedan detenidas hasta aprobación.
