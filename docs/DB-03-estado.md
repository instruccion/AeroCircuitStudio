# DB-03 — Estado de recuperación e integración sintética

Fecha: 2026-11-16 America/Caracas

## Revisión DB-03.6

Ver [revisión de seguridad, restauración y cierre técnico](DB-03.6-revision-seguridad-restauracion.md). Los archivos privados quedan desactivados sin token y el proceso de restauración aislada está preparado, pero ningún dump/restauración real fue ejecutado. El banco DB-03 es un editor de campos simplificado, no el editor gráfico CAD. No se activa catálogo real ni se declara el cierre integral de DB-03.

## Límite de seguridad

La integración descrita aquí no está conectada al catálogo activo del Estudio de Componentes. Los repositorios `localComponentRepository` y `localLibraryRepository` siguen siendo la fuente actual del frontend. No se importan, combinan ni sobrescriben datos de navegador. No se ejecutaron migraciones.

Los respaldos originales fueron revisados en ChatGPT y se reportan como dos copias del origen `http://127.0.0.1:5173`, con 12 componentes idénticos. No están disponibles como archivo local en este entorno: no se verificaron aquí su tamaño ni SHA-256 y no se inspeccionaron sus payloads. No se concluye pérdida, ni se determina con la copia no local si las modificaciones anteriores están completas o si existió un componente 13. No se vuelve a solicitar una exportación; cuando exista una ruta local proporcionada se podrá verificar en solo lectura.

## Contratos preparados

- `GET /api/v1/components` lista identidades, código, revisión vigente y `rowVersion`; no carga catálogo predeterminado.
- `GET /api/v1/components/:componentId` devuelve la identidad y puntero a revisión vigente.
- `GET /api/v1/components/:componentId/revisions/:revisionId` recupera geometría, terminales, posiciones, estados y transiciones de una revisión.
- `GET /api/v1/libraries` recupera bibliotecas, categorías y membresías. El esquema existente no persiste el orden de las bibliotecas; el orden devuelto es solo presentación determinista por ID.
- `PUT /api/v1/components/:componentId/revisions/:revisionId/draft` actualiza in-place una revisión `draft` con `rowVersion` esperada; una revisión publicada/incompatible o una versión obsoleta se rechaza con conflicto. La actualización no agrega una revisión por cada guardado.
- `app/src/component-catalog/mariadb-test-client.ts` provee un cliente aislado para endpoints de ensayo. Requiere `?dbMode=synthetic` y loopback; no se conecta a `localStorage` ni está cableado al catálogo original.

El mapeador sintético conserva la revisión frontend completa como snapshot JSON en metadatos, además de representar geometría, variantes, terminales/posiciones y estados/transiciones en las entidades relacionales. Rechaza recuperar snapshots o relaciones incompletas, en lugar de descartar campos desconocidos. El round-trip se cubre con pruebas. Esto aún no constituye una política aprobada para importar los símbolos reales.

## Ciclo sintético verificado desde la interfaz

En Chrome, con `?dbMode=synthetic`, el Estudio creó y editó un componente sintético. Se detuvo la API antes del guardado; la interfaz mostró error, se recargó la aplicación y recuperó la geometría pendiente y terminales desde el diario. Tras reiniciar la API, se compararon versión/revisión, se reintentó explícitamente y el servidor confirmó SHA-256 y `rowVersion=4`. La revisión permaneció `draft` sin nueva revisión. Luego se reinició normalmente la API, se recargó Chrome y el Estudio recuperó geometría y `P1-EDITED` desde MariaDB con botón Guardar deshabilitado. El registro sintético permanece en `aerocircuit_studio_test`.

Los errores de red conservan el borrador en `aerocircuit.db03.synthetic.pending.v1`; no existe fallback a `DEFAULT_CATALOG`. El diario solo se retira al validar recibo, hash y rowVersion del mismo snapshot. Si el reintento encuentra una versión distinta, se bloquea y no hace sobrescritura automática. El diario cubre el modo sintético; no está conectado al catálogo original.

## Diario temporal y almacenamiento privado

DB-03.5 implementa el diario `aerocircuit.db03.synthetic.pending.v1` solo para los borradores sintéticos. No toca las tres claves locales existentes. El reintento compara versión/estado/revisión, exige recibo coincidente y conserva el diario ante falla o conflicto.

La API implementa `POST/GET /api/v1/private-files`, manifiestos y SHA-256 para exportaciones de componentes/proyectos, referencias y artefactos ZIP/binarios de backup. No se configuraron raíces ni se crearon directorios. Requiere `AEROCIRCUIT_DATA_ROOT` y `AEROCIRCUIT_BACKUP_ROOT` absolutos y fuera del repositorio; la raíz de backup debe existir y estar separada. El destino externo no se eligió ni aprobó todavía, así que no se ejecutaron escrituras allí.

`api/scripts/backup-test-data.ps1` y `verify-backup.ps1` preparan respaldo/validación del ensayo. No se ejecutaron. Una restauración solo se haría en un esquema aislado autorizado; no se ejecutaron dumps ni importaciones.

## Verificación

Verificación automatizada final: API, 31 pruebas aprobadas y 4 omitidas (integración separada); suite MariaDB real, 4/4 aprobadas en `aerocircuit_studio_test`; frontend, 157/157 aprobadas; build TypeScript/Vite y build API aprobados; lint frontend aprobado sin advertencias. No se cuentan las cuatro pruebas omitidas de la suite unitaria como aprobadas. La suite MariaDB probó dos actualizaciones sucesivas sobre el mismo borrador sin duplicar la revisión, referencias, geometría, conflicto por versión obsoleta y bloqueo publicado. Los registros sintéticos de integración permanecen en la base de ensayo; no se hizo limpieza.

La prueba manual en Chrome incluye fallo API antes del guardado, recuperación tras recarga, comparación/reintento, y reinicio normal de API tras la confirmación. La compilación de Vite mostró únicamente la advertencia existente de bundle principal mayor de 500 kB. La integración MariaDB verifica dos guardados sucesivos de `draft` sin duplicar revisión y rechaza cambios a una revisión publicada, conservando su geometría. No se hizo un control concurrente desde dos ventanas reales de navegador; el conflicto stale-version se verifica en integración.

## Pendiente

1. Aprovisionar dos raíces privadas con ACL local y elegir/autorizar el destino externo de backup; probar los endpoints con ese destino.
2. Ejecutar backup/verificación tras configurar el archivo de opciones protegido; probar restauración solo en un esquema aislado autorizado.
3. Recibir la ruta local al respaldo original entregado en ChatGPT para verificar tamaño/hash e inventariar payloads en solo lectura.
4. DB-04 comprobará desde interfaz las instancias de esquemáticos, con FK y snapshot de revisión/representación.
5. No importar datos reales ni cambiar la fuente principal sin autorización posterior.
