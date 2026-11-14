# AeroCircuit Studio — prototipo local

Editor local experimental con React, TypeScript estricto, Vite y JointJS Community. No hay backend, base de datos, autenticación ni motor de simulación. Los seis símbolos son geometría SVG original dibujada para este prototipo; no proceden del archivo `referencias/Simbologia.rar`.

## Requisitos y arranque en Windows

Requiere Node.js 22.12+ (el entorno de implementación se verificó con Node 24.22.1) y npm 10+. Desde PowerShell:

```powershell
cd C:\wamp64\www\AeroCircuitStudio\app
npm install
npm run dev
```

Vite mostrará la URL local, normalmente `http://localhost:5173/`. Para comprobación automática y build:

```powershell
npm test
npm run build
npm run lint
```

## Uso

- Pulse o arrastre un símbolo desde Biblioteca al lienzo. Conecte terminales arrastrando desde un puerto circular a otro.
- Mantenga Ctrl al seleccionar para selección múltiple. Arrastre un elemento para moverlo; el editor lo ajusta a la rejilla cuando esa opción está activa. `R` rota la selección 90°; Delete elimina selección y cables incidentes.
- Use rueda/área de desplazamiento para desplazar el viewport; Shift + arrastre sobre el fondo mueve la vista. Los controles superiores ajustan el zoom.
- Añada hojas con `+`, cambie de hoja desde las pestañas; cada una conserva su propio gráfico, conectividad e historial.
- Use `Guardar JSON` para descargar un archivo `.aerocircuit.json`; use `Abrir` para restaurarlo.

## Estudio de Componentes (Fase 2)

Desde la navegación superior abra `Biblioteca · Estudio de Componentes`.

- `＋ Crear componente` inicia un borrador local. La columna izquierda permite buscar por nombre, código, familia y dominio; `Duplicar` crea identidad/revisión nuevas.
- En `Símbolo`, active línea, rectángulo o círculo y pulse en el lienzo para añadir geometría original; `Terminal` coloca un puerto en las coordenadas locales del clic. También puede editar directamente la ruta SVG. `Deshacer forma` revierte la última primitiva y `Limpiar vectores` elimina las primitivas añadidas; no borra la ruta base ni los terminales.
- En `Terminales` configure identificador, ubicación, dominio, interfaz declarada, rol, dirección y causalidad. La lista de interfaces sugiere entradas del registro, pero conserva el ID explícito. Propiedades, variables y restricciones que no estén respaldadas deben quedar vacías o desconocidas.
- `Características`, `Comportamiento`, `Fallas` y `Validación` separan atributos y contratos editoriales. No ejecutan simulación ni validan la aeronavegabilidad.
- `Guardar` persiste el catálogo en el `localStorage` del origen local. `Exportar` descarga un JSON que puede importarse en otra sesión/navegador. No se crea un archivo automáticamente. JSON Schema v1 y validaciones adicionales se ejecutan al importar y guardar.
- `Nueva revisión` copia el contenido vigente como borrador versionado. El consumo desde CAD agrega referencias `definitionRevisionId`/`definitionVersion` y conserva snapshot de puertos dentro del gráfico; editar el catálogo no actualiza instancias existentes.

El catálogo inicial incluye nueve componentes genéricos en borrador: resistencia, SPST, bobina/ contacto de relé NA, diodo, motor eléctrico, válvula neumática, válvula hidráulica y sensor de presión. Los dominios y las interfaces describen contratos de conectividad sin fijar valores operacionales. El registro incluye ATA 29 como clasificación, sin afirmar aprobación de equipo.

## Modelo y límites de esta fase

El archivo separa `graph` (representación de JointJS) de `componentInstances` y `connections` (instancias y extremos semánticos con ID de elemento, ID de terminal, dominio y ruta). `sheetGraphs`, `sheetComponentInstances` y `sheetConnections` conservan el contenido por hoja. Las redes se derivan solo de la identidad de endpoints compartidos; una intersección visual no crea conectividad. Para ramificar, agregue la unión explícita y conecte sus terminales. El parser JSON aplica una validación estructural acotada, comprueba que cables e instancias gráficas correspondan a la topología semántica y rechaza tipos de celda o atributos SVG arbitrarios.

Los atributos operacionales inician como desconocidos, los modelos futuros como `null` y la validación como `unvalidated`. Editar un atributo no lo valida ni asigna ecuaciones. Las pestañas de simulación y troubleshooting son marcadores de navegación, no funciones implementadas.

La importación PDF/imagen solo tiene contratos TypeScript iniciales (`PlanImportAdapter`, `ImportProposal`); no hay carga, análisis ni reconocimiento. En el catálogo aún faltan importación SVG con sanitizer dedicado, polilíneas/arcos/texto/reflexión/edición de nodos, selector para consultar revisiones históricas, campos UI completos de variables/restricciones/aplicabilidad y validación exhaustiva del JSON anidado. El validador de interfaces está probado como servicio independiente; la conexión CAD todavía usa su adaptador sencillo y requiere presentar diagnósticos detallados. El historial CAD guarda snapshots en memoria y no persiste entre sesiones. Aún faltan selección por rectángulo, edición de puntos de ruta, cruces con salto gráfico y referencias entre hojas. La librería JointJS y Ajv hacen que Vite advierta que el chunk principal excede 500 kB sin comprimir.

JointJS Community es MPL-2.0; revisar y mantener los avisos y requisitos de redistribución del código cubierto al preparar cualquier distribución. JointJS+ no está instalado.
