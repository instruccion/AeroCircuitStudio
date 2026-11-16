# API local — infraestructura DB-02

La API local solo admite `aerocircuit_studio_test` sobre MariaDB 11.4 en `127.0.0.1:3307`. No es fuente principal del catálogo del frontend.

## Preparación local (no ejecutar sin DB de ensayo autorizada)

1. Copiar `.env.example` a `.env` y poner credenciales técnicas locales. No guardar `.env` ni compartirla.
2. `npm install`
3. `npm run build`
4. `npm test`
5. Con una instancia MariaDB de ensayo creada/autorizada y cuenta mínima, `npm run test:integration` con `RUN_MARIADB_INTEGRATION=true`.
6. `npm run dev` enlaza solo `127.0.0.1:3301`; readiness informa MariaDB 11.4.
7. `npm run migrate:status` es de solo lectura. `npm run migrate:up` aplica migraciones una sentencia a la vez, conserva checksum SHA-256 del archivo original y rechaza estados no registrados o parciales. No reintenta migraciones fallidas; una revisión manual y autorización son necesarias.

La API exige variables explícitas y separa cuentas de runtime y migración. Ninguna conexión habilita `multipleStatements`. `health/ready` hace una consulta `SELECT`; un error de conexión no carga `DEFAULT_CATALOG`. No conectar el frontend todavía.
