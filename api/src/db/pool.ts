import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise'
import type { ApiConfig } from '../config/env.js'

type PoolRole = 'runtime' | 'migration'
export function createPool(config: ApiConfig, role: PoolRole = 'runtime'): Pool {
  const migration = role === 'migration'
  return mysql.createPool({
    host: config.dbHost,
    port: config.dbPort,
    user: migration ? config.migrationDbUser : config.dbUser,
    password: migration ? config.migrationDbPassword : config.dbPassword,
    database: config.dbName,
    connectionLimit: migration ? 1 : 5,
    waitForConnections: true,
    queueLimit: 10,
    enableKeepAlive: true,
    charset: 'utf8mb4',
    timezone: 'Z',
    multipleStatements: false,
    namedPlaceholders: true,
  })
}

export async function assertMariaDb(pool: Pool, expectedVersion: string, expectedHostname: string, expectedPort = 3307): Promise<{ version: string; comment: string; port: number; hostname: string }> {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT VERSION() AS version, @@version_comment AS comment, @@port AS port, @@hostname AS hostname',
  )
  const server = rows[0] as RowDataPacket & { version: string; comment: string; port: number; hostname: string } | undefined
  if (!server || !/mariadb/i.test(server.comment) && !/mariadb/i.test(server.version)) throw new Error('El servidor configurado no se identifica como MariaDB; conexión rechazada.')
  const version = /^(\d+\.\d+)/.exec(server.version)?.[1]
  if (version !== expectedVersion || server.port !== expectedPort || server.hostname !== expectedHostname) throw new Error(`Instancia MariaDB no autorizada: se esperaba ${expectedVersion} ${expectedHostname}:${expectedPort}; se obtuvo ${server.version} ${server.hostname}:${server.port}.`)
  const [databaseRows] = await pool.query<RowDataPacket[]>('SELECT DATABASE() AS databaseName')
  if (databaseRows[0]?.databaseName !== 'aerocircuit_studio_test') throw new Error('La conexión no seleccionó exactamente aerocircuit_studio_test.')
  return server
}
