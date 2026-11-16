# ADR-010: Persistencia compartida con MariaDB

- **Estado:** decisión de motor aprobada por el usuario; arquitectura y esquema de DB-01 propuestos, pendientes de revisión antes de implementar.
- **Fecha:** 2026-11-16.
- **Ámbito:** `C:\wamp64\www\AeroCircuitStudio`. Esta ADR no autoriza crear bases/usuarios/tablas, ejecutar migraciones ni importar datos existentes.

## Contexto y decisión

La biblioteca y el registro organizativo actualmente se guardan en `localStorage`; los documentos del Estudio también. El CAD mantiene el grafo/proyecto en memoria React/JointJS y Guardar/Abrir intercambia un archivo `.aerocircuit.json`. El almacenamiento del navegador está aislado por esquema + host + puerto; 5173 y 5174 no comparten datos. Se elige MariaDB ya instalado con WampServer como almacenamiento común futuro. React solo se comunicará con una API; no tendrá credenciales SQL.

## Diagnóstico local de solo lectura (2026-11-16)

| Servicio/instalación | Evidencia observada | Resultado |
|---|---|---|
| MariaDB WampServer | `C:\wamp64\bin\mariadb\mariadb11.4.9\bin\mysqld.exe`; servicio `wampmariadb64` | versión 11.4.9, servicio Running, inicio Manual |
| Configuración MariaDB | `C:\wamp64\bin\mariadb\mariadb11.4.9\my.ini` | `port=3307`, `datadir=c:/wamp64/bin/mariadb/mariadb11.4.9/data` |
| Conexión de solo lectura | `mariadb.exe --no-defaults --protocol=tcp --host=127.0.0.1 --port=3307 --user=root ... SELECT VERSION(), @@version_comment, @@port, @@hostname, CURRENT_USER()` | `11.4.9-MariaDB`, `MariaDB Server`, `3307`, instancia local; no se consultaron tablas de negocio |
| MySQL separado | servicio `wampmysqld64`, ejecutable bajo `C:\wamp64\bin\mysql\mysql8.4.7`; listener 3306 | Running, separado; sin cambios ni conexiones realizadas |
| Apache WampServer | servicio `wampapache64`; config de Apache `Listen 0.0.0.0:80`, `Listen [::0]:80`, `Listen 127.0.0.1:8055` | Running |
| phpMyAdmin | `C:\wamp64\apps\phpmyadmin5.2.3`; `http://127.0.0.1/phpmyadmin/` | HTTP 200; login ofrece destinos MySQL y MariaDB; no se autenticó |
| Node.js del shell | `node --version`, `npm --version` | Node 24.22.1, npm 12.0.2. La API debe validar la versión soportada por el Fastify/mysql2 elegido antes de fijar engines/dependencias. |

La instancia de MariaDB escucha en 3307 y MySQL en 3306. Una futura conexión de API debe fijar explícitamente `127.0.0.1:3307` y comprobar `VERSION()`/`@@version_comment` antes de cualquier DDL. No se creó `aerocircuit_studio`, no se cambió configuración ni privilegios, y no se detuvieron servicios.

## Inventario del frontend y persistencia actual

| Datos | Ubicación actual | Persistencia efectiva |
|---|---|---|
| Catálogo maestro (`ComponentCatalog`: componente ID, puntero a revisión actual y lista de revisiones con SVG, variantes, terminales, parámetros, comportamiento/estados, fallas, aplicabilidad, validación) | `app/src/component-catalog/catalog.ts`; `CATALOG_STORAGE_KEY = aerocircuit.component-catalog.v1` | `localStorage`; si no existe clave, `load()` devuelve `DEFAULT_CATALOG` clonado (12 componentes). Un JSON inválido lanza error. |
| Bibliotecas, categorías y membresías | `app/src/component-catalog/libraries.ts`; `LIBRARY_REGISTRY_STORAGE_KEY = aerocircuit.library-registry.v1` | `localStorage`; clave ausente produce registro semilla. Las membresías usan IDs de definición y categoría. |
| Documentos de ensayo del Estudio: snapshot de revisión, instancias, conexiones, runtime states y eventos | `app/src/component-lab/lab.ts`; `COMPONENT_LAB_STORAGE_KEY = aerocircuit.component-lab.v1` | `localStorage`; lista de documentos. El snapshot copia la revisión de origen. |
| Proyecto CAD: metadata de proyecto/hojas, grafo JointJS por hoja, instancias, conexiones semánticas, referencias | `ProjectDocument` en `app/src/domain.ts`; guardado/lectura en `app/src/App.tsx` | No hay repositorio persistente local automático. Estado actual en memoria React/refs/JointJS. Archivo `.aerocircuit.json` mediante Guardar/Abrir es el único almacenamiento duradero implementado para esquemas. |
| Selección, hoja activa, undo/redo, estado de UI y del lienzo | React, refs, JointJS y `SnapshotHistory` | Memoria; se pierde al cerrar/recargar, salvo datos incluidos al exportar explícitamente. |
| sessionStorage / IndexedDB | Búsqueda estática de `app/src` | No se encontraron usos productivos. |

Claves productivas encontradas: las tres anteriores. `localStorage.clear()` aparece solamente en pruebas. El catálogo por defecto tiene **12** componentes; ello no prueba qué existía en el origen 5173.

### Puertos 5173/5174 y recuperación

No asumir pérdida del componente adicional. Cada origen debe inspeccionarse y respaldarse de forma independiente: `http://127.0.0.1:5173/` y `http://127.0.0.1:5174/` (también `localhost` es un host distinto). No cambiar origen ni importar mientras se prepara copia. El backup de cada origen debe ser un archivo local fuera del repositorio, de solo lectura frente al origen, con manifiesto `{origin, exportedAt, appVersion/commit, key, componentCount, byteLength, sha256}` y payload exacto para cada clave presente. En `component-catalog`, `componentCount` se obtiene de `components.length` tras parsear sin guardar; si la clave no existe, registrar `missing`, no sustituir silenciosamente por los 12 defaults. Incluir `aerocircuit.component-lab.v1`, aunque su JSON no represente el catálogo maestro.

Hoy UI ofrece descarga del catálogo maestro y exportación/importación de un documento de laboratorio; no tiene exportador completo de registro de bibliotecas ni paquete integral de respaldo local. Los proyectos CAD exportan archivos individuales mediante Guardar, y el proyecto no se puede recuperar desde localStorage tras cerrar la pestaña. Antes de migración real habrá que preparar/habilitar un exportador de solo lectura desde DevTools/API de navegador para las tres claves por cada origen, además de guardar individualmente los archivos `.aerocircuit.json` existentes por hoja/proyecto. Nunca combinar automáticamente. Entregar inventario comparativo por ID y revisión, geometría, terminales/estados y membresías; resolver colisiones solo con decisión expresa del usuario. No commitear payloads, capturas que contengan datos, credenciales ni dumps privados.

## Modelo relacional propuesto

Convenciones: InnoDB, `utf8mb4`, IDs estables de aplicación (UUID/ULID como `CHAR(36)`/`CHAR(26)` o `BINARY(16)` tras spike; conservar los IDs maestro existentes como clave externa estable/mapeo), UTC `DATETIME(6)`, `created_at`, `updated_at` y `row_version` para actualizaciones optimistas. DDL exacto y tipos se validarán contra MariaDB 11.4 antes de migrar.

```mermaid
erDiagram
  COMPONENT_DEFINITIONS ||--o{ COMPONENT_REVISIONS : versiona
  COMPONENT_REVISIONS ||--o{ COMPONENT_REPRESENTATIONS : representa
  COMPONENT_REVISIONS ||--o{ COMPONENT_TERMINALS : define
  COMPONENT_REVISIONS ||--o{ COMPONENT_OPERATIONAL_STATES : declara
  COMPONENT_OPERATIONAL_STATES ||--o{ COMPONENT_STATE_TRANSITIONS : origen_destino
  LIBRARIES ||--o{ LIBRARY_CATEGORIES : organiza
  LIBRARY_CATEGORIES ||--o{ LIBRARY_CATEGORIES : padre
  COMPONENT_DEFINITIONS ||--o{ LIBRARY_MEMBERSHIPS : aparece
  LIBRARIES ||--o{ LIBRARY_MEMBERSHIPS : contiene
  LIBRARY_CATEGORIES ||--o{ LIBRARY_MEMBERSHIPS : clasifica
  PROJECTS ||--o{ SCHEMATIC_DOCUMENTS : contiene
  SCHEMATIC_DOCUMENTS ||--o{ SCHEMATIC_SHEETS : tiene
  SCHEMATIC_SHEETS ||--o{ COMPONENT_INSTANCES : coloca
  COMPONENT_REVISIONS ||--o{ COMPONENT_INSTANCES : fija_revision
  COMPONENT_REPRESENTATIONS ||--o{ COMPONENT_INSTANCES : fija_representacion
  SCHEMATIC_SHEETS ||--o{ CONNECTION_INSTANCES : contiene
  CONNECTION_INSTANCES ||--o{ CONNECTION_ENDPOINTS : termina
  SCHEMATIC_SHEETS ||--o{ JUNCTIONS : une
  SCHEMATIC_DOCUMENTS ||--o{ DOCUMENT_REFERENCES : cita
  COMPONENT_DEFINITIONS ||--o{ CHANGE_HISTORY : audita
  PROJECTS ||--o{ CHANGE_HISTORY : audita
  SCHEMA_MIGRATIONS ||--o{ CHANGE_HISTORY : versiona
```

| Tabla | Clave/relaciones e integridad propuestas |
|---|---|
| `component_definitions` | PK ID maestro estable; unique `code` si el dominio confirma unicidad; nombre visible no único; `current_revision_id` se actualiza transaccionalmente y referencia una revisión de la misma definición (FK compuesta diferida por estrategia de insert/update). `row_version`. |
| `component_revisions` | PK ID de revisión estable; FK `component_id`; unique (`component_id`,`revision_number`) y (`component_id`,`version`); status editorial/validación sin elevarlos a aprobación aeronáutica; `created_at`, `source_backup_id`/procedencia. Una revisión publicada es inmutable; editar crea nueva. |
| `component_representations` | PK; FK revision; nivel 1–3 + `variant_id`, unique por revisión/nivel/variante. `geometry_json` versionado conserva `path`, primitives, groups, subpaths, stroke, transforms y coordenadas; dimensiones y hash SHA-256 para detectar geometría distinta. ATA no filtra biblioteca. |
| `component_terminals` | FK revisión; `terminal_id` estable dentro de revisión, unique (`revision_id`,`terminal_id`); dominio/interfaz/dirección/rol, variables y restricciones JSON validadas. Coordenadas técnicas no se derivan de render. |
| `component_terminal_positions` | FK compuesta a terminal de la revisión y representación exacta; unique (`representation_id`,`terminal_id`); conserva coordenadas locales de cada representación sin cambiar la identidad estable del terminal. |
| `component_operational_states` | FK revisión; ID estado estable; label/kind/initial/controlValue, variantes gráficas referidas a representación cuando sea posible. Mantener validación editorial declarativa. |
| `component_state_transitions` | FK revisión y estados from/to; unique transición ID; mode/command/condition; constraints para validar referencias y transición dentro de la misma revisión. |
| `libraries` | PK; nombre y metadatos organizativos; unique del nombre normalizado solo si se decide el alcance global/por usuario. No contiene geometría ni revisiones técnicas. |
| `library_categories` | PK; FK biblioteca; `parent_id` nullable con FK compuesta que impida padre en biblioteca distinta; sibling unique sobre nombre normalizado (NULL parent requiere estrategia de columna generada o validación transaccional); `sort_order`; impedir ciclos en servicio/transacción. |
| `library_memberships` | FK definición, biblioteca y categoría opcional; unique (`component_id`,`library_id`,`category_id`); operaciones afectan membresía solamente, no instancias ni revisiones. Semántica NULL categoría se concreta con índice generado/flag para evitar duplicados según MariaDB. |
| `projects` | PK; title, `row_version`, timestamps; propiedad/tenant queda fuera hasta definir autenticación y tenancy, no inventar usuario. |
| `schematic_documents` | PK; FK proyecto; `schema_version`, drawing level del documento, estado `draft/saved`, hoja activa y metadatos; ATA aplicable al documento. `row_version` para concurrencia y recuperación de borradores confirmados. |
| `schematic_sheets` | PK; FK documento; nombre/número, tamaño, metadatos/ATA opcionales. Unique hoja dentro del documento. |
| `component_instances` | PK; FK hoja, definición, revisión exacta y representación exacta; tag, transforms, override JSON. FK compuesta garantiza que revisión/representación pertenecen al componente; snapshot de puertos/geometría de instancia JSON conserva compatibilidad de esquemas antiguos y no cambia con la revisión actual. |
| `connection_instances` | PK; FK hoja; dominio/interfaz, ruta y topología como JSON versionado (segmentos, cruces explícitos); capa geométrica JointJS no es la fuente única de conectividad. `row_version`. |
| `connection_endpoints` | PK o clave compuesta connection + ordinal; FK conexión; endpoint polimórfico no se deja sin control: `component_instance_id` XOR `junction_id`, terminal ID obligatorio cuando sea componente y FK compuesta a terminal snapshot de la instancia. Checks se verifican en MariaDB 11.4; si no bastan, triggers evitables y validación transaccional en servicio. |
| `junctions` | PK; FK hoja; nodo explícito de dominio/posición y relación topológica. Cruce sin unión queda en route JSON como cruce explícitamente desconectado, no genera junction. |
| `document_references` | PK; FK documento (o hoja cuando sea evidencia localizada); URI/documento, página, región, nota, origen y estado de revisión; no afirma verificación técnica. |
| `change_history` | PK; aggregate type/id, actor nullable hasta definir autenticación, action, timestamp, correlation ID y diff/redacción JSON. Nunca guardar secretos ni payload completo sin política de retención. Inmutable desde API normal. |
| `schema_migrations` | PK version/id; checksum, applied_at, aplicación y lote; migrador valida checksum y solo aplica scripts no aplicados; transacción cuando MariaDB lo soporte en DDL, planear explícitamente que DDL puede producir commits implícitos. |
| `backup_records` (opcional) | Añadir solo si necesitamos ledger de respaldos: ID, fecha UTC, scope/ origen, versión de esquema, destino lógico sin ruta sensible, checksum, verificación/restauración de ensayo. No almacenar backup dentro de la misma BD ni asumir que fila de registro prueba que el backup es restaurable. |

### Reglas relacionales clave

- Una identidad maestra referencia varias revisiones; terminales y representaciones pertenecen a revisión concreta. No sobrescribir revisión anterior.
- `component_instances` fija definición + revisión + representación; un cambio a `current_revision_id` jamás altera un esquema guardado. Snapshot versionado de JointJS protege round-trip mientras normalizamos lo estructurado.
- Una representación nivel 1/2/3 es variante de la misma identidad cuando es el mismo componente. No crear representación ausente para forzar los tres niveles.
- Las bibliotecas son una proyección organizativa reusada por membresías; cambiar clasificación no cambia datos técnicos.
- La conectividad no se calcula por proximidad gráfica. Endpoint referencia instancia + terminal ID o junction explícita; validar mismos límites de documento/hoja y compatibilidad de dominio/interfaz en el servicio.
- Guardar todas las entidades de una operación relacionada en una transacción. Actualización requiere `expected_row_version`; `UPDATE ... WHERE row_version = ?` y aumento atómico, cero filas significa conflicto y no reemplaza datos. Respuesta debe devolver la versión confirmada.

## API separada propuesta

```text
AeroCircuitStudio/
  api/
    src/{server,config,db,plugins,modules,schemas,errors}/
    migrations/            # SQL versionado; preparar no equivale a ejecutar
    tests/{unit,integration}/
    package.json
    tsconfig.json
    .env.example
```

- Fastify + TypeScript; `mysql2/promise` en acceso DB; validar DTOs en Fastify JSON Schema/Ajv y validadores de dominio existentes antes de SQL. No compartir tablas desde el browser ni duplicar reglas geométricas en rutas.
- Capas: config segura → pool MariaDB → repositorios transaccionales → servicios de dominio (revisión, membresía, documento) → rutas versionadas `/api/v1`.
- Rutas candidatas: `GET /health/ready` (respuesta identifica motor/versión sin credenciales), GET/POST `/components`, GET `/components/:id/revisions/:revisionId`, POST nueva revisión con `expectedRevision`/row version, CRUD `/libraries` y `/categories`, POST/DELETE membresías, GET/POST `/projects`, GET/PUT esquemáticos/documentos con `If-Match` row-version. POST responde solo tras COMMIT y confirma `documentId`, `rowVersion`, checksum y savedAt. 409 para conflictos; 422 para validación; 503 sin persistir cuando DB ausente. No caer a DEFAULT_CATALOG como si una lectura fallida fuera catálogo vacío.
- `POST /backups/export` en futuro exporta una fuente/ámbito explícito a archivo de operador local sin publicar payload ni aceptar import por defecto. `POST /backups/inspect` solo analiza hashes/IDs/contadores/diffs y nunca escribe. Import será herramienta protegida, modo dry-run obligatorio, reporte de conflicto y confirmación separada por lote.
- Escucha en `127.0.0.1` solo, puertos de API reservados y documentados (sugerencia 3001, pendiente revisar ocupación). CORS exacto para orígenes autorizados `http://127.0.0.1:5174` y temporalmente 5173 durante recuperación; no comodín/credenciales globales. Vite 5174 ya quedó fijado localmente en cambio pendiente anterior. API rechaza hosts/orígenes no previstos y protege CSRF si incorpora cookies; autenticación local aún debe diseñarse.
- `.env` ignorado, `.env.example` solo nombres/descripciones/placeholders no reales. Usuario exclusivo de MariaDB, host restringido a localhost y privilegios solo sobre `aerocircuit_studio` necesarios para DML; cuenta separada de migración con DDL, no root en runtime. Credencial fuera de Git, shell, logs y frontend. No crear esas cuentas ahora.
- mysql2 cliente oficial Node para protocolo MySQL/MariaDB. La compatibilidad de Node 24 + Fastify/mysql2 y de tipos/JSON/`CHECK` se debe fijar en spike e integración con base de ensayo real; consultas con placeholders y límites; sin concatenación de valores.

## Migraciones y datos

1. **DB-01 (este documento):** diagnóstico read-only, ER y propuesta; espera revisión/aprobación. No existe DDL ejecutable entregado ni fue ejecutado.
2. **DB-02:** solo con aprobación, crear API/env.example/lockfile; integrar con una base y cuenta aisladas de ensayo, ejecutar migraciones en BD de ensayo, validar `VERSION()`, CORS, fallos, transacciones, consistencia, geometry round-trip. Añadir DDL incremental, checksum y dry-run; pruebas no apuntan a catálogo real.
3. **DB-03:** después de respaldo validado y autorización expresa, exportar 5173 y 5174 por separado, contar/hash, comparar IDs/revisiones/geometrías/terminales/estados/membresías, emitir diff; dry-run de import sin escrituras. Resolver cada conflicto con decisión humana; importar copia elegida a ensayo, validar y restaurar ensayo; solo entonces preparar importación real en lote autorizado.
4. **DB-04:** importar/guardar documentos y hojas, representaciones de instancias, enlaces, endpoints, cruces/junctions y referencias. Comparar hash de JSON serializado antes/después; guardar/abrir multihoja; concurrencia 409; apagar DB sin que UI marque éxito ni cambie catálogo en memoria por defaults.
5. **DB-05:** journal/historial, restauración, simulación de fallo/reinicio y drills de backup en DB aislada. Aceptación manual tras cierre Chrome, reinicio Vite/Apache/MariaDB, acceso desde ambos puertos contra misma API y recuperación exacta.

No ejecutar DDL de DB-01. MariaDB realiza commits implícitos en varias operaciones DDL: migraciones no se suponen rollbackables por transacción; usar cambios forward-only, checksums, snapshot de base aislada, pasos aditivos y script inverso revisado solo para ensayo. Datos reales nunca se usan para pruebas.

## Respaldo y restauración

- Antes de DB-03: (A) exportar por origen 5173 y 5174 cada clave local en su contexto original a ficheros separados con hash; (B) inventariar/guardar los JSON CAD y laboratorios disponibles; (C) backup lógico MariaDB solo después de la futura creación de la BD, con herramienta/versión/fecha, checksum, y destino local privado fuera de Git. No incluir datos de otras DB Wamp.
- Respaldo periódico: `mariadb-dump --host=127.0.0.1 --port=3307 --single-transaction --routines --events aerocircuit_studio` a archivo privado con manifiesto/checksum; evaluar datos DDL/trigger según se implementen. No ejecutar en esta fase.
- Restauración: dump en instancia/puerto/base aislada `aerocircuit_studio_restore_test` con cuenta restringida; validar `VERSION()`, migraciones/checksums, conteos, FK, hashes de geometría, terminales, memberships y round-trip de proyectos; solo si todo coincide registrar resultado. Nunca restaurar encima de origen real como prueba.
- Backups no se guardan en `docs/`, ni repositorio. El `.gitignore` ya ignora `.env`, extensiones de DB comunes y carpetas `backups/`; dump `.sql` está ignorado globalmente. Añadir reglas específicas API/logs si DB-02 introduce salidas nuevas.

## Riesgos y pruebas de aceptación

| Riesgo | Mitigación/aceptación |
|---|---|
| Confundir MariaDB 3307 con MySQL 3306 | Fijar puerto y comprobar `VERSION()`/comentario en startup/health; prueba falla cerrada ante motor/puerto incorrecto. |
| Pérdida/conflicto entre localStorage 5173/5174 | Backup separado con origen + hash + conteos; no import automático; informe de conflictos por ID y geometría. |
| Fallo API/DB causa fallback a catálogo default | Resultado de carga con estado error; no guardar default; UI conserva catálogo existente en memoria y marca no disponible/no guardado; prueba de falla real. |
| Revisiones/terminales se reescriben | Revisión append-only; geometría exacta JSON + SHA; terminal IDs como filas; snapshots inmutables de instancia; round-trip integral. |
| Pérdida de transacciones multihoja o enlaces | Guardar documento/hojas/instancias/conexiones/endpoints en transacción; fallo forzado y comprobar rollback en base aislada. |
| Edición concurrente pisa cambios | `row_version`/ETag, 409 y reload/diff; prueba con dos clientes. |
| DDL no rollbackable | Scripts forward-only, checksum y snapshot de ensayo; evitar DROP/TRUNCATE, ensayo de restauración. |
| Credenciales/CORS exponen DB | sin credenciales en front/Git/log; runtime no-root con privilegio scoped; bind localhost; CORS allowlist; inspección de build. |
| JSON versionado pierde estructura relacional | JSON solo para geometría/topología compleja; revisión, terminal, instancia, endpoint, membresía y migración tienen identidad relacional/FK. |
| Afirmar persistencia sin reinicio real | Aceptación exige DB MariaDB de ensayo real, no mocks; cierre/reapertura navegador, reinicios Vite/API/MariaDB, acceso desde dos orígenes, backup y restauración aislada. |

**Criterios de aprobación de DB-01:** confirmar diagrama y tablas/constraints; aprobar si el snapshot gráfico/JSON por hoja es complemento de las relaciones normalizadas; fijar autenticación/tenancy y estándar ID; revisar puerto API/CORS. Una vez aprobada DB-01, el siguiente hito es únicamente DB-02 y no migrará catálogos reales.

## Verificación DB-01

- `git branch --show-current`, `git rev-parse HEAD`, `git status --short`, `git diff --stat`, `git diff --check`: rama `feature/interaccion`, HEAD `f3768543eb33aa376205dbea1d566f4d2a9019d2`; ya existían cambios locales de selección múltiple y registro, conservados sin staging/revert.
- Búsqueda `rg` productiva por storage: tres claves localStorage; no se encontraron sessionStorage/IndexedDB en `app/src` (tests limpian únicamente su entorno).
- Windows: servicios `wampmariadb64`, `wampmysqld64`, `wampapache64` Running. Listeners confirmados: MariaDB 3307, MySQL 3306, Apache 80. Conexión MariaDB de solo lectura y phpMyAdmin HTTP 200.
- No se crearon base/usuario/tablas ni se ejecutó migración/importación. No se corrieron pruebas automatizadas: DB-01 es documentación/diagnóstico y la autorización pide detenerse para revisión.
- **Pendiente:** acceso a ambos almacenes locales 5173/5174 para producir backups reales. No se fabricó ni incluyó respaldo en repositorio; el procedimiento anterior queda diseñado para una tarea explícita de exportación.

## Contratos definitivos de persistencia para DB-02

Estos contratos fijan las garantías para implementar repositorios; no convierten la API scaffold en almacenamiento activo:

1. **Identidad estable:** `component_id` y `terminal_id` son IDs de dominio, opacos, sensibles a mayúsculas/bytes y no se regeneran al mover origen. El ID de terminal es único dentro de la identidad de revisión; su definición se referencia por `revision_id + terminal_id`. Los IDs legado de `ComponentRecord.id` y `ComponentPort.id` se conservan tal cual; no adoptar UUID nuevo para reemplazarlos durante la importación.
2. **Revisión inmutable:** una edición guarda `revision_number + 1` como nueva fila append-only y mueve el puntero `current_revision_id` con compare-and-swap (`row_version` esperado). No se actualizan ni borran revisiones, representaciones, terminales, posiciones, estados o transiciones publicadas; la migración prepara guardas SQL y el API ofrecerá solo append.
3. **Geometría/estados por revisión:** cada revisión posee todas sus representaciones nivel/variante, geometría JSON exacta con hash y posiciones de terminal por representación. Estados y transiciones se relacionan a esa revisión. Cambiar representación no altera identidad del terminal ni revisión anterior; no se rellenan niveles que falten.
4. **Instancia CAD:** cada instancia guarda FK compuesta a componente+revisión y a representación de esa revisión. Conserva snapshot JSON validado de definición/puertos/geometría que se utilizó al colocarla y terminales snapshot para endpoints. Una revisión nueva nunca muta documentos viejos. Una FK impide referencias a revisión/representación de otro componente.
5. **Organización:** `library_memberships` relaciona definición maestra, biblioteca y categoría opcional. Categoría padre debe pertenecer a la misma biblioteca; las categorías no apuntan a revisión y cambiar nombre, árbol u orden no escribe componentes ni documentos. La operación de reasignación organiza miembros en transacción; conserva membresías en otras bibliotecas.
6. **ATA:** ATA es metadata relacional de `schematic_documents` (tabla puente documento/ATA) y referencias de evidencia, no filtro ni FK restrictiva de biblioteca, definición, representación o instancia.
7. **Concurrencia:** cada agregado mutable usa `row_version`. Update exige versión esperada y hace `UPDATE ... WHERE row_version=?`, incrementando en la misma transacción. Si no afecta una fila, responde HTTP 409 y conserva ambas versiones; nunca usa last-write-wins silencioso.
8. **Confirmación atómica:** guardar revisión + hijos/puntero, membresía y su cambio de auditoría, o documento + hojas + instancias + snapshots de terminal + conexiones + endpoints + uniones + referencias se hace dentro de una transacción. Solo después de `COMMIT` se devuelve receipt (versión, fecha y hash) y la UI marca guardado. Ante fallo, rollback, error legible y dirty-state permanece.
9. **Fallos de recuperación:** ausencia de fila devuelve NOT_FOUND; JSON inválido o conflictivo devuelve 422; conflicto de versión 409; MariaDB no disponible 503. Error de lectura nunca se interpreta como “catálogo vacío”, no llama `DEFAULT_CATALOG`, no reemplaza estado/catálogo visible y no habilita una escritura derivada de defaults. El error se mantiene visible hasta recuperar/recargar explícitamente.
10. **Borrador recuperable:** los documentos tienen `status=draft|saved` y un endpoint explícito de guardado de borrador con la misma transacción/row version que el documento final. El autosave futuro será explícito, con debounce, feedback “Pendiente/Guardando/Guardado/Error” y recibo confirmado; mientras no haya respuesta de COMMIT no se considera durable. DB-04 debe rehidratar borrador, hoja activa, cada grafo JSON, topología y dirty/conflict state. `localStorage` no participa como fallback de escritura de BD.
11. **Historial/respaldos:** `change_history` registra actor nullable hasta definir autenticación, agregado, acción, tiempo UTC, correlation ID y diff redactado dentro de la misma transacción de negocio. `backup_records` registra checksum/metadatos y prueba de restauración, no almacena dump. Dump independiente, hash externo y restauración en BD aislada son necesarios para llamar restaurable a un backup.
12. **Compatibilidad JSON vigente:** conservar `ProjectDocument.schemaVersion: 1` y el archivo `.aerocircuit.json` sin renombrar o reserializar destructivamente. DB guarda el documento crudo/versionado y grafos JointJS como snapshot fiel, además de las proyecciones relacionales para FKs, queries e integridad. El `parseProjectJson` existente sigue validando entradas/exports v1. Los campos opcionales o desconocidos que no contradigan el schema se preservan al round-trip; se registra un `schemaVersion` nuevo antes de cambiar contrato. Primera importación prueba ida y vuelta de hashes por hoja y terminal/conexión IDs. La API no interpreta cercanía gráfica como conectividad y no infiere aprobación técnica.

### Invariantes y pruebas DB-02/DB-04

- Alta de componente/revisión con terminales, variantes L1/L2/L3 presentes y estados: comprobar IDs, orden/propiedades, coordenadas/hash; crear nueva revisión y comprobar versión vieja byte-equivalente.
- FK: impedir instancia con componente/revisión/representación cruzados; impedir endpoint con instancia de otra hoja, terminal ausente, junction de otra hoja, terminal snapshot con revisión incorrecta, o target ambiguo. Clasificar cruce gráfico sin unión sin crear junction.
- Organización: evitar categoría padre de otra biblioteca, doble membresía idéntica y ciclo; reubicar membresía conservando definición, otras bibliotecas e instancias.
- Documento v1: import/export repetido preserva project/document/sheet/component/connection/terminal IDs, snapshots, geometría, ATA documental, capas gráficas y referencias. Verificar 1, 2 y múltiples hojas y todos los endpoints.
- Concurrencia: dos clientes leen row version n; primera guarda n+1; la segunda obtiene 409 y conserva el dirty draft local para comparar/recargar.
- Atomicidad: inyectar error entre escritura de instancias y endpoints; verificar rollback de todo el agregado y que respuesta nunca incluya recibo de guardado.
- Recuperación: API/DB caído durante `GET`/`PUT`; validar 503, catálogo/estado en memoria no sustituido por defaults, pendiente persistente visible. Reiniciar Vite/API/Chrome y verificar recuperación solo después de commit confirmado.
- Backup: guardar dumps fuera del repo, restaurar en esquema/base de ensayo aislada y comparar checksums, conteos, FK y hash geométrico.
