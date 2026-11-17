# DB-03 — Estado de recuperación e integración sintética

Fecha: 2026-11-16 America/Caracas

## Límite de seguridad

La integración descrita aquí no está conectada al catálogo activo del Estudio de Componentes. Los repositorios `localComponentRepository` y `localLibraryRepository` siguen siendo la fuente actual del frontend. No se importan, combinan ni sobrescriben datos de navegador. No se ejecutaron migraciones.

El respaldo del perfil de Chrome con datos aún debe confirmarse y verificarse antes de inventariar sus geometrías o decidir qué origen contiene la versión válida. La observación previa de la sesión encontró 12 componentes en `http://127.0.0.1:5173`, pero no acredita por sí sola que las modificaciones anteriores estén incluidas ni determina si existió un componente número 13. Los respaldos vacíos de otros orígenes no prueban pérdida de información.

## Contratos preparados

- `GET /api/v1/components` lista identidades, código, revisión vigente y `rowVersion`; no carga catálogo predeterminado.
- `GET /api/v1/components/:componentId` devuelve la identidad y puntero a revisión vigente.
- `GET /api/v1/components/:componentId/revisions/:revisionId` recupera geometría, terminales, posiciones, estados y transiciones de una revisión.
- `GET /api/v1/libraries` recupera bibliotecas, categorías y membresías. El esquema existente no persiste el orden de las bibliotecas; el orden devuelto es solo presentación determinista por ID.
- `app/src/component-catalog/mariadb-test-client.ts` provee un cliente aislado para endpoints de ensayo. Requiere habilitación explícita y loopback; no se conecta a `localStorage` ni está cableado al catálogo original.

El documento de revisión devuelve las estructuras vectoriales almacenadas sin normalizarlas; las claves JSON originales se conservan. Antes de usar datos reales hará falta un mapeador revisado entre metadatos/revisiones persistidos y `ComponentRevision` del frontend, así como respaldos completos verificados.

## Verificación

Se añadieron pruebas del cliente para selección explícita de modo sintético, consultas, estado de guardado confirmado, conflicto de versión y error sin fallback. La integración MariaDB real se ejecutó contra `aerocircuit_studio_test` con datos sintéticos; sus registros de prueba se conservan de acuerdo con el protocolo DB-02.

## Pendiente

1. Recibir el archivo exportado desde el perfil con datos.
2. Verificar existencia, tamaño, JSON, origen/metadatos y SHA-256 sin editarlo.
3. Inventariar componentes, IDs, revisiones, geometrías, terminales, bibliotecas y categorías y contrastar cualquier evidencia disponible del supuesto componente 13.
4. Revisar el adaptador/mapa de dominio y la experiencia visible de ensayo antes de conectar una interfaz.
5. No importar nada real sin una autorización separada.
