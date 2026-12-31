export interface ParsedSqlStatement {
  index: number
  startLine: number
  sql: string
}

export class SqlParseError extends Error {
  constructor(message: string, readonly line: number) {
    super(`${message} (línea ${line})`)
    this.name = 'SqlParseError'
  }
}

interface ParseOptions {
  backslashEscapes?: boolean
}

const isWhitespace = (character: string | undefined): boolean => character !== undefined && /\s/.test(character)
const isDashCommentWhitespace = (character: string | undefined): boolean => character !== undefined && (isWhitespace(character) || /[\x00-\x08\x0e-\x1f\x7f]/.test(character))

/**
 * Splits MariaDB migration text without treating delimiters inside quoted values,
 * identifiers, or comments as statement boundaries. Supports mysql-client
 * DELIMITER directives for compound statements such as triggers and procedures.
 * Ordinary comments are removed; executable/version and optimizer comments stay
 * attached to their SQL statement.
 */
export function parseSqlStatements(source: string, options: ParseOptions = {}): ParsedSqlStatement[] {
  const backslashEscapes = options.backslashEscapes ?? true
  const statements: ParsedSqlStatement[] = []
  let statement = ''
  let statementHasCode = false
  let statementStartLine = 1
  let line = 1
  let index = 0
  let delimiter = ';'
  let quote: "'" | '"' | '`' | null = null

  const append = (text: string, hasCode = false) => {
    if (hasCode && !statementHasCode) statementStartLine = line
    statement += text
    statementHasCode ||= hasCode
  }
  const advance = (text: string) => {
    for (const character of text) if (character === '\n') line++
    index += text.length
  }
  const emit = () => {
    const sql = statement.trim()
    if (statementHasCode && sql) statements.push({ index: statements.length + 1, startLine: statementStartLine, sql })
    statement = ''
    statementHasCode = false
  }

  while (index < source.length) {
    if (!quote && (index === 0 || source[index - 1] === '\n')) {
      const lineEnd = source.indexOf('\n', index)
      const candidateEnd = lineEnd < 0 ? source.length : lineEnd
      const candidate = source.slice(index, candidateEnd).replace(/\r$/, '')
      const directive = /^[\t ]*DELIMITER[\t ]+(\S+)[\t ]*$/i.exec(candidate)
      if (directive) {
        if (statementHasCode) throw new SqlParseError('DELIMITER solo puede aparecer entre sentencias', line)
        delimiter = directive[1]!
        if (!delimiter || /\s/.test(delimiter)) throw new SqlParseError('Delimitador SQL inválido', line)
        advance(source.slice(index, lineEnd < 0 ? candidateEnd : lineEnd + 1))
        continue
      }
    }

    const character = source[index]!
    const next = source[index + 1]

    if (quote) {
      append(character, true)
      if (backslashEscapes && character === '\\' && quote !== '`' && next !== undefined) {
        append(next, true)
        advance(character + next)
        continue
      }
      if (character === quote) {
        if (next === quote) {
          append(next, true)
          advance(character + next)
          continue
        }
        quote = null
      }
      advance(character)
      continue
    }

    if (character === "'" || character === '"' || character === '`') {
      quote = character
      append(character, true)
      advance(character)
      continue
    }

    if (character === '-' && next === '-' && isDashCommentWhitespace(source[index + 2])) {
      const end = source.indexOf('\n', index)
      const comment = source.slice(index, end < 0 ? source.length : end)
      append(' ')
      advance(comment)
      continue
    }

    if (character === '#') {
      const end = source.indexOf('\n', index)
      const comment = source.slice(index, end < 0 ? source.length : end)
      append(' ')
      advance(comment)
      continue
    }

    if (character === '/' && next === '*') {
      const end = source.indexOf('*/', index + 2)
      if (end < 0) throw new SqlParseError('Comentario de bloque sin cerrar', line)
      const comment = source.slice(index, end + 2)
      const executableComment = comment.startsWith('/*!') || /^\/\*M!/i.test(comment) || comment.startsWith('/*+')
      if (executableComment) append(comment, true)
      else append(comment.replace(/[^\r\n]/g, ' '))
      advance(comment)
      continue
    }

    if (source.startsWith(delimiter, index)) {
      emit()
      advance(delimiter)
      continue
    }

    append(character, !isWhitespace(character))
    advance(character)
  }

  if (quote) throw new SqlParseError('Literal o identificador entre comillas sin cerrar', line)
  if (delimiter !== ';' && statementHasCode) throw new SqlParseError(`Sentencia sin delimitador final ${delimiter}`, line)
  emit()
  return statements
}
