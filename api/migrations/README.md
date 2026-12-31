# Migraciones SQL

`0001_core_schema.sql` es la migración inicial autorizada para `aerocircuit_studio_test`, MariaDB 11.4.9 en 127.0.0.1:3307.

El runner valida nombre de base exacto, hostname, motor, versión y puerto; calcula SHA-256; rechaza cambios a migraciones ya aplicadas y si encuentra tablas no registradas se detiene sin limpiar/reintentar. Ejecuta sentencias secuencialmente y registra versión/checksum después. MariaDB hace commits implícitos en DDL: ante error, conserva el estado parcial para diagnóstico; no reintenta ni borra objetos.

Antes de aplicar, revisar el archivo y confirmar que no incluye DROP, TRUNCATE, CREATE DATABASE/USER, GRANT/REVOKE o referencias a esquemas ajenos. El DDL no contiene semillas ni datos de catálogos reales.

La base de ensayo actual contiene un estado `PARTIAL_OR_UNTRACKED` de 0001. No ejecutar `migrate:up` para repararlo. El procedimiento de revisión está aislado en `api/recovery/` y requiere autorización expresa, una comprobación previa exacta y verificación posterior antes de registrar la reconciliación.
