import { describe, expect, it } from 'vitest'
import { parseSafeSvgGeometry } from './svg-import'

describe('importación geométrica SVG', () => {
  it('extrae una ruta SVG local y rechaza contenido activo y referencias', () => {
    expect(parseSafeSvgGeometry('<svg viewBox="0 0 80 60"><path d="M 0 20 H 80"/></svg>').path).toBe('M 0 20 H 80')
    expect(() => parseSafeSvgGeometry('<svg viewBox="0 0 80 60"><script/></svg>')).toThrow()
    expect(() => parseSafeSvgGeometry('<svg viewBox="0 0 80 60"><path d="M0 0" fill="url(https://example.invalid/x)"/></svg>')).toThrow()
    expect(() => parseSafeSvgGeometry('<svg viewBox="10 10 80 60"><path d="M 0 20 H 80"/></svg>')).toThrow()
  })
})
