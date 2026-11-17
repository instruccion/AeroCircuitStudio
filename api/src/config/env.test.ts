import { describe, expect, it } from 'vitest'
import { resolve } from 'node:path'
import { parseConfig } from './env.js'

const valid = { DB_NAME: 'aerocircuit_studio_test', DB_USER: 'aerocircuit_app', DB_PASSWORD: 'local-test-only', MIGRATION_DB_USER: 'aerocircuit_migrator', MIGRATION_DB_PASSWORD: 'migration-test-only', CORS_ORIGINS: 'http://127.0.0.1:5174,http://127.0.0.1:5173', DATABASE_REQUIRED_HOSTNAME: 'QLMIQ001LEA77' }

describe('parseConfig', () => {
  it('limita conexión y base a MariaDB de ensayo', () => {
    const config = parseConfig(valid)
    expect(config.dbHost).toBe('127.0.0.1')
    expect(config.dbPort).toBe(3307)
    expect(config.dbName).toBe('aerocircuit_studio_test')
    expect(config.dbUser).not.toBe(config.migrationDbUser)
  })
  it('rechaza bases u orígenes fuera del alcance, root y cuentas compartidas', () => {
    expect(() => parseConfig({ ...valid, DB_NAME: 'aerocircuit_studio' })).toThrow(/exactamente/)
    expect(() => parseConfig({ ...valid, DB_PORT: '3306' })).toThrow(/3307/)
    expect(() => parseConfig({ ...valid, DB_USER: 'root' })).toThrow(/no-root/)
    expect(() => parseConfig({ ...valid, MIGRATION_DB_USER: 'aerocircuit_app' })).toThrow(/distintas/)
    expect(() => parseConfig({ ...valid, HOST: '0.0.0.0' })).toThrow(/loopback/)
    expect(() => parseConfig({ ...valid, DB_HOST: '192.168.1.2' })).toThrow(/127.0.0.1/)
    expect(() => parseConfig({ ...valid, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/)
  })
  it('solo acepta raíces privadas absolutas fuera del proyecto y respaldo separado', () => {
    expect(() => parseConfig({ ...valid, AEROCIRCUIT_DATA_ROOT: resolve('private-test-data') })).toThrow(/dentro del repositorio/)
    expect(() => parseConfig({ ...valid, AEROCIRCUIT_DATA_ROOT: 'relative\\private-data' })).toThrow(/absoluta/)
    expect(() => parseConfig({ ...valid, AEROCIRCUIT_DATA_ROOT: 'C:\\Private\\Aero\\data', AEROCIRCUIT_BACKUP_ROOT: 'C:\\Private\\Aero\\data\\backups' })).toThrow(/sin anidamiento/)
    const config = parseConfig({ ...valid, AEROCIRCUIT_DATA_ROOT: 'C:\\Users\\test\\AppData\\Local\\AeroCircuitStudio\\data', AEROCIRCUIT_BACKUP_ROOT: 'E:\\AeroCircuitStudio\\backups' })
    expect(config.dataRoot).toContain('AeroCircuitStudio')
    expect(config.backupRoot).toContain('backups')
  })
  it('solo acepta una credencial privada local de alta entropía y no habilita una débil', () => {
    expect(parseConfig(valid).privateFilesToken).toBeNull()
    expect(() => parseConfig({ ...valid, AEROCIRCUIT_PRIVATE_FILES_TOKEN: 'too-short' })).toThrow(/32 y 512/)
    expect(parseConfig({ ...valid, AEROCIRCUIT_PRIVATE_FILES_TOKEN: 'synthetic-test-token-with-32-chars-minimum' }).privateFilesToken).toBe('synthetic-test-token-with-32-chars-minimum')
  })
})
