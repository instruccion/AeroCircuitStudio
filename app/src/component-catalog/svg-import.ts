import type { SymbolDefinition } from './types'

const safePathCharacters = /^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\-\s]*$/

/** Imports path geometry only; active SVG, styling, transforms, scripts and external references are rejected. */
export function parseSafeSvgGeometry(source: string, fallbackLevel: 1 | 2 | 3 = 3): SymbolDefinition {
  if (typeof DOMParser === 'undefined') throw new Error('El importador SVG requiere un navegador con DOMParser.')
  const document = new DOMParser().parseFromString(source, 'image/svg+xml')
  if (document.querySelector('parsererror') || document.documentElement.localName !== 'svg') throw new Error('El archivo no contiene un SVG válido.')
  const svg = document.documentElement
  if (svg.querySelector('script,style,foreignObject,image,use,iframe,object,embed,animate,filter')) throw new Error('El SVG contiene elementos activos o referencias externas que no se importan.')
  for (const element of [svg, ...Array.from(svg.querySelectorAll('*'))]) {
    if (!['svg', 'g', 'path'].includes(element.localName)) throw new Error(`Elemento SVG no permitido: ${element.localName}`)
    for (const attribute of Array.from(element.attributes)) {
      if (/^on/i.test(attribute.name) || ['href', 'style', 'transform'].includes(attribute.name.toLowerCase()) || /url\s*\(|javascript:|https?:/i.test(attribute.value)) throw new Error(`Atributo SVG no permitido: ${attribute.name}`)
    }
  }
  const viewBox = svg.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number)
  if (viewBox && (viewBox.length !== 4 || viewBox[0] !== 0 || viewBox[1] !== 0)) throw new Error('El viewBox SVG debe comenzar en el origen local (0, 0).')
  const width = viewBox?.length === 4 ? viewBox[2]! : Number.parseFloat(svg.getAttribute('width') ?? '')
  const height = viewBox?.length === 4 ? viewBox[3]! : Number.parseFloat(svg.getAttribute('height') ?? '')
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 20 || height < 20 || width > 10000 || height > 10000) throw new Error('El SVG requiere viewBox o dimensiones locales válidas.')
  const paths = Array.from(svg.querySelectorAll('path')).map((element) => element.getAttribute('d')?.trim() ?? '').filter(Boolean)
  if (paths.length === 0 || paths.some((path) => !safePathCharacters.test(path))) throw new Error('El SVG debe contener geometría path compatible y no vacía.')
  return { width, height, path: paths.join(' '), level: fallbackLevel, primitives: [], mirrorX: false, mirrorY: false }
}
