import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { parseSqlStatements, SqlParseError } from './sqlParser.js'

describe('parseSqlStatements', () => {
  it('ignora comentarios simples y respeta semicolons en literales e identificadores', () => {
    const sql = [
      '-- comentario inicial ;',
      '# comentario hash ;',
      '/* comentario de bloque ; */',
      "SELECT 'a;b', 'can\\'t;c', 'doubled'';quote', \"double;quote\", `back;tick`, `doubled``;tick`; -- final ;",
      'SELECT 2 # final ;',
    ].join('\n')
    const parsed = parseSqlStatements(sql)
    expect(parsed.map(({ sql: statement }) => statement)).toEqual([
      "SELECT 'a;b', 'can\\'t;c', 'doubled'';quote', \"double;quote\", `back;tick`, `doubled``;tick`",
      'SELECT 2',
    ])
    expect(parsed.map(({ index }) => index)).toEqual([1, 2])
  })

  it('no trata -- como comentario si no le sigue espacio o control', () => {
    expect(parseSqlStatements('SELECT 1--value; SELECT 2;').map(({ sql }) => sql)).toEqual(['SELECT 1--value', 'SELECT 2'])
    expect(parseSqlStatements('SELECT 1--\u0001comment; SELECT 2;').map(({ sql }) => sql)).toEqual(['SELECT 1'])
  })

  it('acepta DELIMITER para cuerpos compuestos sin dividir sus semicolons internos', () => {
    const sql = [
      'DELIMITER $$',
      "CREATE TRIGGER test_trigger BEFORE INSERT ON test_table FOR EACH ROW BEGIN SET @note = 'a;b'; SET @other = 2; END$$",
      'DELIMITER ;',
      'SELECT 1;',
    ].join('\n')
    const parsed = parseSqlStatements(sql)
    expect(parsed).toHaveLength(2)
    expect(parsed[0]?.sql).toContain("SET @note = 'a;b'; SET @other = 2;")
    expect(parsed[1]?.sql).toBe('SELECT 1')
  })

  it('mantiene comentarios ejecutables/versionados y elimina solo comentarios ordinarios', () => {
    const parsed = parseSqlStatements('/*!40101 SET @a = 1 */; SELECT /*+ MAX_EXECUTION_TIME(1000) */ 2;')
    expect(parsed).toHaveLength(2)
    expect(parsed[0]?.sql).toBe('/*!40101 SET @a = 1 */')
    expect(parsed[1]?.sql).toBe('SELECT /*+ MAX_EXECUTION_TIME(1000) */ 2')
  })

  it('omite comentarios sueltos y rechaza estructuras sin cierre', () => {
    expect(parseSqlStatements('-- only ;\n# only ;\n/* only ; */')).toEqual([])
    expect(() => parseSqlStatements("SELECT 'unterminated;" )).toThrow(SqlParseError)
    expect(() => parseSqlStatements('SELECT 1 /* unterminated')).toThrow(SqlParseError)
    expect(() => parseSqlStatements('DELIMITER $$\nSELECT 1;')).toThrow(SqlParseError)
  })

  it('respeta NO_BACKSLASH_ESCAPES cuando el servidor lo declara', () => {
    expect(parseSqlStatements("SELECT 'a\\'; SELECT 2", { backslashEscapes: false })).toHaveLength(2)
    expect(() => parseSqlStatements("SELECT 'a\\'; SELECT 2", { backslashEscapes: true })).toThrow(SqlParseError)
  })

  it('segmenta la migración histórica sin alterarla y omite los separadores de sus comentarios', async () => {
    const source = await readFile(new URL('../../migrations/0001_core_schema.sql', import.meta.url), 'utf8')
    const parsed = parseSqlStatements(source)
    expect(parsed).toHaveLength(37)
    expect(parsed.filter(({ sql }) => /^CREATE TABLE/i.test(sql))).toHaveLength(23)
    expect(parsed.filter(({ sql }) => /^ALTER TABLE/i.test(sql))).toHaveLength(2)
    expect(parsed.filter(({ sql }) => /^CREATE TRIGGER/i.test(sql))).toHaveLength(12)
    const formerSplit = source.split(';').map((part) => part.trim()).filter((part) => part && !/^--[^\r\n]*$/.test(part))
    const brokenCommentTail = formerSplit.find((part) => part.includes('esta migración solo declara'))
    expect(brokenCommentTail).toContain('CREATE TRIGGER trg_revision_immutable_update')
  })
})
