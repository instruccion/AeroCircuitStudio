export interface ApiConfig {
  host: string
  port: number
  dbHost: string
  dbPort: number
  dbName: 'aerocircuit_studio_test'
  dbUser: string
  dbPassword: string
  migrationDbUser: string
  migrationDbPassword: string
  corsOrigins: string[]
  requiredMariaDbMajorMinor: '11.4'
  requiredMariaDbHostname: string
  databaseRequired: boolean
}

function portValue(value: string | undefined, fallback: number, name: string): number {
  const number = value === undefined || value === '' ? fallback : Number(value)
  if (!Number.isInteger(number) || number < 1 || number > 65535) throw new Error(`${name} debe ser un puerto entre 1 y 65535.`)
  return number
}

export function parseConfig(env: NodeJS.ProcessEnv): ApiConfig {
  const host = env.HOST ?? '127.0.0.1'
  if (host !== '127.0.0.1' && host !== '::1' && host !== 'localhost') throw new Error('La API local solo puede enlazarse a loopback.')
  const dbHost = env.DB_HOST ?? '127.0.0.1'
  if (dbHost !== '127.0.0.1') throw new Error('La conexión MariaDB de DB-02 debe usar 127.0.0.1.')
  const dbPort = portValue(env.DB_PORT, 3307, 'DB_PORT')
  if (dbPort !== 3307) throw new Error('DB_PORT debe apuntar a MariaDB de WampServer (3307).')
  const dbName = env.DB_NAME ?? ''
  if (dbName !== 'aerocircuit_studio_test') throw new Error('DB_NAME debe ser exactamente aerocircuit_studio_test; se rechaza cualquier otra base.')
  const dbUser = env.DB_USER ?? ''
  const dbPassword = env.DB_PASSWORD ?? ''
  const migrationDbUser = env.MIGRATION_DB_USER ?? ''
  const migrationDbPassword = env.MIGRATION_DB_PASSWORD ?? ''
  for (const [name, user] of [['DB_USER', dbUser], ['MIGRATION_DB_USER', migrationDbUser]] as const) {
    if (!/^[a-z][a-z0-9_]{0,31}$/i.test(user) || user.toLowerCase() === 'root') throw new Error(`${name} debe ser una cuenta técnica no-root válida.`)
  }
  if (dbUser === migrationDbUser) throw new Error('La cuenta de runtime y la cuenta de migración deben ser distintas.')
  if (!dbPassword || dbPassword === 'replace-me-locally' || !migrationDbPassword || migrationDbPassword === 'replace-me-locally') throw new Error('Configura las dos contraseñas locales; no se permiten valores por defecto.')
  const corsOrigins = (env.CORS_ORIGINS ?? '').split(',').map((item) => item.trim()).filter(Boolean)
  if (!corsOrigins.length || corsOrigins.some((origin) => !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))) throw new Error('CORS_ORIGINS debe contener exclusivamente orígenes HTTP explícitos de loopback.')
  const requiredMariaDbMajorMinor = env.DATABASE_REQUIRED_VERSION ?? '11.4'
  if (requiredMariaDbMajorMinor !== '11.4') throw new Error('DB-02 requiere MariaDB 11.4.')
  const requiredMariaDbHostname = env.DATABASE_REQUIRED_HOSTNAME ?? ''
  if (!/^[A-Za-z0-9.-]{1,128}$/.test(requiredMariaDbHostname)) throw new Error('DATABASE_REQUIRED_HOSTNAME debe identificar la instancia WampServer verificada.')
  return {
    host,
    port: portValue(env.PORT, 3301, 'PORT'),
    dbHost,
    dbPort,
    dbName,
    dbUser,
    dbPassword,
    migrationDbUser,
    migrationDbPassword,
    corsOrigins,
    requiredMariaDbMajorMinor,
    requiredMariaDbHostname,
    databaseRequired: env.DATABASE_REQUIRED === 'true',
  }
}
