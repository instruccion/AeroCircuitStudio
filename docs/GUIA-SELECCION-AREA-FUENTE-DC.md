# Validación manual: selección de Fuente DC

1. En PowerShell ejecuta `cd C:\wamp64\www\AeroCircuitStudio\app` y `npm run dev`.
2. Abre la URL local que muestra Vite y entra a **Biblioteca → Estudio de Componentes**.
3. Selecciona **Fuente DC genérica**, abre **Símbolo** y deja **Geometría base**.
4. En **Área**, elige **Inclusión completa**. Con **Seleccionar / mover**, arrastra desde una zona vacía hasta encerrar el símbolo completo: líneas, círculo central y signos +/−.
5. Al soltar, comprueba que indique **6 objeto(s) seleccionado(s)** y que el círculo central también esté resaltado en naranja.
6. Cambia **Área** a **Intersección** y arrastra un rectángulo pequeño que cruce solo parte del círculo. Debe seleccionarse el subtrazado circular aunque no esté contenido completamente.
7. Opcional: vuelve a inclusión completa, pulsa **Agrupar**, mueve y escala el conjunto, y después **Desagrupar**. Los terminales positivo y negativo deben conservar sus IDs.

No guardes si solo estás comprobando. La prueba usa la geometría original del catálogo sin modificarla.
