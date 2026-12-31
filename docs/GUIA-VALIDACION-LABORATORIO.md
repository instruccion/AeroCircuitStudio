# Guía reproducible: laboratorio aislado de símbolos

**Propósito:** comprobar a mano el flujo con una definición genérica de ensayo. No usar aquí un símbolo de mantenimiento ni datos de un fabricante. Los borradores de la ficha pueden ser usados para la prueba sin guardarlos en el catálogo maestro.

## Iniciar

En PowerShell:

```powershell
Set-Location C:\wamp64\www\AeroCircuitStudio\app
npm run dev
```

Abrir la URL local que imprima Vite (normalmente `http://localhost:5173/`). No usar una URL distinta a la mostrada por el proceso.

## Recorrido de ensayo

| Paso | Acción | Comprobación esperada |
|---|---|---|
| 1 | Abrir **Biblioteca → Estudio de Componentes** y pulsar **Crear componente**. En Identificación, darle un nombre como `ENSAYO LOCAL - no aeronáutico`. | La ficha aparece como borrador sin fabricante, referencia ni valores nominales preasignados. |
| 2 | Abrir **Símbolo**, seleccionar **Línea** y hacer clic en el centro del lienzo. Se agrega un segmento horizontal genérico. | La geometría aparece y la ficha muestra cambios sin guardar. La herramienta crea una forma por clic; no dibuja una polilínea libre. |
| 3 | En **Terminales**, pulsar **Activar herramienta de terminal y colocar en el lienzo** y hacer clic dos veces en extremos separados. | Aparecen dos puertos. Sus IDs iniciales son estables (`P1`, `P2`); la UI actual no permite cambiar el campo ID. |
| 4 | Arrastrar cada círculo de terminal a la posición deseada. En su tarjeta, editar nombre/etiqueta, dominio, interfaz, rol, dirección y multiplicidad. Para compatibilidad de ensayo, declarar el mismo dominio e interfaz en ambos; por ejemplo `electrical_power` y una misma interfaz de prueba. | La posición cambia en coordenadas locales; el identificador permanece. El laboratorio solo valida igualdad de dominio/interfaz declarados. |
| 5 | Abrir **Características** y agregar un parámetro. Dejar nominal y límites vacíos si no se conocen; se puede probar un límite sin describirlo como dato real. En Terminales, probar también el campo **Restricciones declaradas (JSON)** con `{}`. | El campo desconocido permanece vacío; el JSON inválido se conserva sin actualizar la restricción. |
| 6 | Pulsar **Probar en laboratorio** y luego **Crear ensayo desde…**. | Se presenta un snapshot de la revisión actual; el encabezado indica que el ensayo está aislado. |
| 7 | Pulsar **＋ Instancia de ensayo**. Hacer clic en un puerto de la primera instancia y en el puerto homólogo de la segunda. | Aparece una línea y el inspector indica una conexión topológica. Elegir los puertos exige dos clics identificados. |
| 8 | Arrastrar una instancia por el cuerpo del símbolo. | La línea se vuelve a dibujar usando la posición de instancia más la posición local del puerto. Comprobar que llega al círculo de terminal. La conexión semántica conserva `instanceId` y `portId`. |
| 9 | Pulsar **Guardar ensayo**. Volver con **Estudio de Componentes** → **Probar en laboratorio**. En **Abrir ensayo guardado**, seleccionar el ensayo. | El ensayo y su relación por IDs se recuperan del repositorio local separado. No es una descarga de archivo: hoy se guarda en `localStorage`. |

## Comprobar que el catálogo maestro no se guardó

Durante el recorrido, **no pulsar Guardar en el Estudio de Componentes**. Para revisar el almacenamiento en Chrome/Edge: abrir DevTools → **Application** → **Local Storage** → origen local de Vite. Confirmar que `aerocircuit.component-lab.v1` contiene el ensayo y que `aerocircuit.component-catalog.v1` conserva el valor previo (si no existía antes, debe seguir ausente). No editar los valores desde DevTools.

Como el borrador nuevo no se guardó en el catálogo, al recargar la página se pierde la ficha de ensayo en memoria. El JSON del laboratorio sí queda almacenado, pero la UI para abrirlo está dentro del Estudio de Componentes asociado a una revisión seleccionada. Para una comprobación de persistencia tras recarga hace falta iniciar el laboratorio desde una definición ya existente o guardar explícitamente el borrador maestro.

## Matriz de verificación al 2026-11-14

| Comportamiento | Estado real |
|---|---|
| Crear ficha, añadir primitivas/puertos y editar campos | Verificado mediante pruebas automatizadas de UI/modelo; navegador no verificado. |
| Arrastrar puerto con ratón | Pendiente de verificación en navegador. El handler existe; las pruebas actuales conservan IDs y comprueban límites del modelo, no el gesto físico. |
| IDs estables de puertos | Verificado mediante pruebas automatizadas; ID autogenerado y no editable en UI. |
| Conectar dos instancias por terminal | Verificado mediante pruebas automatizadas de UI y modelo; navegador no verificado. |
| Mover instancia y mantener endpoint ligado | Verificado mediante prueba de modelo con relación por IDs y coordenadas actualizadas; visualmente en navegador queda pendiente. |
| Guardar/reabrir ensayo dentro del almacenamiento local | Verificado mediante prueba automatizada repository round-trip y UI de guardado; navegador no verificado. No se descarga un `.json` a disco. |
| Aislamiento del catálogo maestro | Verificado mediante prueba automatizada: la clave y definición del catálogo quedan intactas al guardar laboratorio. Navegador no verificado. |
| Restricciones/variables/características editables | Parcial: editor de campos implementado; validación unitaria de tipos/límites, pero la manipulación visual del formulario no se ha comprobado en navegador. |
| Compatibilidad técnica de conexiones | Parcial: solo igualdad de dominio e interfaz; no determina seguridad ni compatibilidad física. |
| Rotar, routing ortogonal, undo/redo del laboratorio, edición de primitivas por arrastre | No implementado en laboratorio/editor actual. |

## Diagnóstico del intento de navegador

El 2026-11-14 se inició Vite en `127.0.0.1:5175` porque los puertos 5173 y 5174 estaban ocupados. El host de acceso del navegador informó que no estaba disponible. No se interactuó con la app ni se cambió su almacenamiento; por eso no se afirma validación visual manual.

## Antes del primer símbolo aeronáutico Nivel 3

1. Repetir esta guía en navegador y comprobar visualmente las conexiones al arrastrar.
2. Resolver ID editable o confirmar que el ID estable generado satisface el flujo de autoría.
3. Decidir cómo abrir ensayos después de recargar sin necesidad de escribir la definición maestra.
4. Aceptar explícitamente las limitaciones de almacenamiento local y los campos aún no probados.
5. Solo entonces seleccionar una referencia autorizada para el primer símbolo Nivel 3, registrar fuente/página/revisión y crear un borrador aislado para revisión. No declarar fidelidad aeronáutica antes de esa comprobación documental.
