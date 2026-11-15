# Guía visual: estados y posiciones de un símbolo genérico

Usa únicamente una definición genérica de ensayo; no alteres ni publiques símbolos de uso aeronáutico.

## Preparación

1. En PowerShell ejecuta `cd C:\wamp64\www\AeroCircuitStudio\app` y luego `npm run dev`. Abre la dirección `Local` que Vite imprima en la consola (por ejemplo, `http://127.0.0.1:5175/` si los puertos anteriores están ocupados).
2. En **Biblioteca → Estudio de Componentes**, pulsa **＋ Crear componente** para hacer la prueba en un borrador nuevo, sin editar una definición existente. Pulsa la pestaña principal **Estados y posiciones** del inspector o **Estados y posiciones · Diseñar** sobre el lienzo. La pestaña **Comportamiento** queda separada para referencias del modelo.
3. En el lienzo, elige **Línea** y arrastra para dibujar una geometría genérica sencilla. En **Estados y posiciones**, añade **Abierto** (Discreta). La primera posición añadida será inicial. Usa la miniatura para seleccionar **Geometría base**, elige **Copiar geometría desde → Geometría base → Copiar al estado actual** para iniciar Abierto con una copia explícita.
4. Selecciona **Duplicar desde esta representación**, escribe **Cerrado** y pulsa **Duplicar representación**. Cambia la geometría de Cerrado en el lienzo, por ejemplo dibujando una segunda línea con orientación distinta. Vuelve a la miniatura **Abierto** y confirma que mantiene el dibujo anterior. El selector de representación del lienzo también cambia cuál geometría se edita.
5. Añade **Intermedia** con clase **Intermedia** y comprueba que aparece como una tercera miniatura, independiente. No se interpola automáticamente entre sus geometrías.
6. Añade dos transiciones dirigidas: **Abierto → Cerrado** y **Cerrado → Abierto**. Indica un comando de ensayo en cada una; añade condición solo para una transición Condicionada. Las condiciones y comandos se guardan como datos, no se ejecutan.
7. Pulsa **Guardar** para guardar el borrador local. En **Comparar A/B**, elige dos representaciones. El fundido es demostrativo y opcional. En el laboratorio, **Origen** y **Destino** muestran geometrías completas por pasos; **Fundido opcional** solo mezcla opacidades y no representa movimiento físico.
8. Pulsa **Probar en laboratorio**, crea un ensayo y añade una instancia. Selecciona la transición y recorre **Origen** y **Destino**. Para comprobar conexiones, primero define terminales en el borrador; sus IDs deben mantenerse al cambiar estado aunque cambie su posición gráfica.
9. Pulsa **Guardar ensayo**. Cambia el selector **Abrir** al mismo ensayo guardado o vuelve a la pantalla inicial del laboratorio y ábrelo desde **Abrir ensayo guardado**. Comprueba que conserva las representaciones y transiciones. El laboratorio está separado del catálogo maestro.

## Interpretación y límites

- `Activo/Pasivo` es clasificación funcional. No representa el estado operativo ni afirma que exista un cálculo.
- Las tarjetas pueden ser discretas, intermedias o referencias continuas. No hay número máximo fijo.
- Los valores de control, unidades y rangos no se rellenan automáticamente. La interpolación geométrica continua permanece sin definir.
- La comparación permite fundido SVG opcional; el laboratorio da además pasos discretos completos de origen y destino. No hay interpolación geométrica ni movimiento calculado.
- Para borrar una posición, pulsa **Eliminar posición…** y confirma explícitamente. Se retiran su variante y las transiciones que la referencian; las otras posiciones, geometrías y los IDs de terminales se conservan.
- La validación automática y DOM no sustituyen la prueba real de ratón ni el SVG exportado abierto en Chrome. Registrar los resultados manuales antes de considerar aceptado este incremento.
