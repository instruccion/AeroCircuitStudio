import type { GraphicStrokeStyle, SvgPathSubpath } from './types'

export const DEFAULT_GRAPHIC_STROKE: GraphicStrokeStyle = {
  width: 1.8, color: '#1d3c4d', dash: 'solid', lineCap: 'round', lineJoin: 'round',
}

const commandPattern = /[a-zA-Z]/g

function stablePathId(index: number, d: string): string {
  let hash = 2166136261
  for (const character of d) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  return `path-${index}-${(hash >>> 0).toString(16)}`
}

/** Splits only at SVG moveto commands, preserving each subpath's source text. */
export function splitSvgSubpaths(d: string): SvgPathSubpath[] | null {
  if (!d.trim() || !/^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\-\s]*$/.test(d)) return null
  const starts = [...d.matchAll(commandPattern)].filter((match) => match[0] === 'M' || match[0] === 'm').map((match) => match.index!)
  if (!starts.length || d.slice(0, starts[0]).trim()) return null
  return starts.map((start, index) => {
    const end = starts[index + 1] ?? d.length
    const source = d.slice(start, end).trim()
    return { id: stablePathId(index, source), d: source, offsetX: 0, offsetY: 0 }
  }).filter((item) => item.d.length > 0)
}

export interface LinearPathNode { x: number; y: number }

export interface GeometryBounds { x: number; y: number; width: number; height: number }
export type SvgMatrix = [number, number, number, number, number, number]

export function parseSvgMatrix(value?: string): SvgMatrix | null {
  if (!value) return null
  const match = /^matrix\(\s*([^)]*)\s*\)$/.exec(value)
  if (!match) return null
  const parts = match[1]!.trim().split(/[\s,]+/).map(Number)
  return parts.length === 6 && parts.every(Number.isFinite) ? parts as SvgMatrix : null
}

export function serializeSvgMatrix(matrix: SvgMatrix): string {
  return `matrix(${matrix.join(' ')})`
}

/** Compose SVG matrices so the right matrix is applied to a point before the left matrix. */
export function multiplySvgMatrices(left: SvgMatrix, right: SvgMatrix): SvgMatrix {
  const [a, b, c, d, e, f] = left
  const [g, h, i, j, k, l] = right
  return [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f]
}

export function transformBounds(bounds: GeometryBounds, matrix?: SvgMatrix | null): GeometryBounds {
  if (!matrix) return bounds
  const [a, b, c, d, e, f] = matrix
  const points = [[bounds.x, bounds.y], [bounds.x + bounds.width, bounds.y], [bounds.x, bounds.y + bounds.height], [bounds.x + bounds.width, bounds.y + bounds.height]].map(([x, y]) => [a * x! + c * y! + e, b * x! + d * y! + f])
  const xs = points.map(([x]) => x!), ys = points.map(([, y]) => y!)
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

type PathCommand = { command: string; values: number[] }

function pathCommands(d: string): PathCommand[] | null {
  const tokens = d.match(/[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?|[a-zA-Z]/g) ?? []
  const arity: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }
  const result: PathCommand[] = []
  let i = 0, command = ''
  try {
    while (i < tokens.length) {
      if (/^[a-zA-Z]$/.test(tokens[i]!)) command = tokens[i++]!
      if (!command || !(command.toUpperCase() in arity)) return null
      const upper = command.toUpperCase(), size = arity[upper]!
      if (upper === 'Z') { result.push({ command, values: [] }); command = ''; continue }
      if (!tokens[i] || /^[a-zA-Z]$/.test(tokens[i]!)) return null
      let first = true
      while (i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]!)) {
        if (i + size > tokens.length) return null
        if (upper === 'A' && (tokens[i + 3] !== '0' && tokens[i + 3] !== '1' || tokens[i + 4] !== '0' && tokens[i + 4] !== '1')) return null
        if (tokens.slice(i, i + size).some((token, index) => /^[a-zA-Z]$/.test(token) || upper === 'A' && (index === 3 || index === 4) ? !['0', '1'].includes(token) : false)) return null
        const values = tokens.slice(i, i + size).map(Number)
        if (!values.every(Number.isFinite)) return null
        const actual = upper === 'M' && !first ? command === 'm' ? 'l' : 'L' : command
        result.push({ command: actual, values }); i += size; first = false
        if (size === 0) break
      }
    }
    return result.length ? result : null
  } catch { return null }
}

const pointAt = (x: number, y: number, px: number, py: number, relative: boolean) => relative ? [x + px, y + py] as const : [px, py] as const
const include = (points: Array<[number, number]>, x: number, y: number) => { if (Number.isFinite(x) && Number.isFinite(y)) points.push([x, y]) }

function quadraticAt(p0: number, p1: number, p2: number, t: number) { const u = 1 - t; return u * u * p0 + 2 * u * t * p1 + t * t * p2 }
function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number) { const u = 1 - t; return u ** 3 * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t ** 3 * p3 }

function curveExtrema(p0: number, p1: number, p2: number, p3?: number): number[] {
  if (p3 === undefined) { const denominator = p0 - 2 * p1 + p2; return denominator === 0 ? [] : [(p0 - p1) / denominator].filter((t) => t > 0 && t < 1) }
  const a = -p0 + 3 * p1 - 3 * p2 + p3, b = 2 * (p0 - 2 * p1 + p2), c = p1 - p0
  if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b].filter((t) => t > 0 && t < 1)
  const discriminant = b * b - 4 * a * c
  return discriminant < 0 ? [] : [(-b + Math.sqrt(discriminant)) / (2 * a), (-b - Math.sqrt(discriminant)) / (2 * a)].filter((t) => t > 0 && t < 1)
}

function arcCenter(x1: number, y1: number, rx0: number, ry0: number, rotation: number, large: number, sweep: number, x2: number, y2: number) {
  let rx = Math.abs(rx0), ry = Math.abs(ry0)
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) return null
  const phi = rotation * Math.PI / 180, cos = Math.cos(phi), sin = Math.sin(phi)
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2
  const xp = cos * dx + sin * dy, yp = -sin * dx + cos * dy
  const scale = xp * xp / (rx * rx) + yp * yp / (ry * ry)
  if (scale > 1) { rx *= Math.sqrt(scale); ry *= Math.sqrt(scale) }
  const largeArc = large >= 0.5, sweepFlag = sweep >= 0.5
  const sign = largeArc === sweepFlag ? -1 : 1
  const factor = sign * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp) / (rx * rx * yp * yp + ry * ry * xp * xp)))
  const cxp = factor * rx * yp / ry, cyp = -factor * ry * xp / rx
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2
  const angle = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const theta = angle(1, 0, (xp - cxp) / rx, (yp - cyp) / ry)
  let delta = angle((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry)
  if (!sweepFlag && delta > 0) delta -= 2 * Math.PI
  if (sweepFlag && delta < 0) delta += 2 * Math.PI
  return { cx, cy, rx, ry, phi, theta, delta }
}

function onArc(angle: number, start: number, delta: number) {
  const tau = Math.PI * 2
  const distance = (a: number, b: number) => ((a - b) % tau + tau) % tau
  return delta >= 0 ? distance(angle, start) <= delta + 1e-9 : distance(start, angle) <= -delta + 1e-9
}

/** Exact axis-aligned bounds for supported SVG path commands. Curves and arcs are measured analytically. */
export function svgPathBounds(d: string): GeometryBounds | null {
  const commands = pathCommands(d)
  if (!commands) return null
  const points: Array<[number, number]> = []
  let x = 0, y = 0, startX = 0, startY = 0, previous = '', cubicControl: [number, number] | null = null, quadControl: [number, number] | null = null
  const add = (px: number, py: number) => include(points, px, py)
  for (const item of commands) {
    const cmd = item.command, upper = cmd.toUpperCase(), rel = cmd !== upper, v = item.values
    if (upper === 'Z') { add(x, y); add(startX, startY); x = startX; y = startY; cubicControl = null; quadControl = null; previous = cmd; continue }
      if (upper === 'M' || upper === 'L') {
      const [nx, ny] = pointAt(x, y, v[0]!, v[1]!, rel)
      if (upper !== 'M') add(x, y)
      add(nx, ny); quadControl = null
      x = nx; y = ny
      if (upper === 'M') { startX = x; startY = y }
      cubicControl = null
    } else if (upper === 'H' || upper === 'V') {
      const nx = upper === 'H' ? rel ? x + v[0]! : v[0]! : x, ny = upper === 'V' ? rel ? y + v[0]! : v[0]! : y
      add(x, y); add(nx, ny); x = nx; y = ny; cubicControl = null; quadControl = null
    } else if (upper === 'C' || upper === 'S') {
      const reflectPrevious = upper === 'S' && ['C', 'S'].includes(previous.toUpperCase()) && cubicControl !== null
      const x1 = reflectPrevious ? 2 * x - cubicControl![0] : upper === 'S' ? x : v[0]!, y1 = reflectPrevious ? 2 * y - cubicControl![1] : upper === 'S' ? y : v[1]!
      const offset = upper === 'C' ? 2 : 0
      const [cx1, cy1] = upper === 'C' ? pointAt(x, y, x1, y1, rel) : [x1, y1]
      const [cx2, cy2] = pointAt(x, y, v[offset]!, v[offset + 1]!, rel)
      const [nx, ny] = pointAt(x, y, v[offset + 2]!, v[offset + 3]!, rel)
      add(x, y); add(nx, ny)
      for (const t of [...curveExtrema(x, cx1, cx2, nx), ...curveExtrema(y, cy1, cy2, ny)]) add(cubicAt(x, cx1, cx2, nx, t), cubicAt(y, cy1, cy2, ny, t))
      x = nx; y = ny; cubicControl = [cx2, cy2]; quadControl = null
    } else if (upper === 'Q' || upper === 'T') {
      const qx: number = upper === 'Q' ? rel ? x + v[0]! : v[0]! : quadControl && ['Q', 'T'].includes(previous.toUpperCase()) ? 2 * x - quadControl[0] : x
      const qy: number = upper === 'Q' ? rel ? y + v[1]! : v[1]! : quadControl && ['Q', 'T'].includes(previous.toUpperCase()) ? 2 * y - quadControl[1] : y
      const offset = upper === 'Q' ? 2 : 0, [nx, ny] = pointAt(x, y, v[offset]!, v[offset + 1]!, rel)
      add(x, y); add(nx, ny)
      for (const t of curveExtrema(x, qx, nx)) add(quadraticAt(x, qx, nx, t), quadraticAt(y, qy, ny, t))
      for (const t of curveExtrema(y, qy, ny)) add(quadraticAt(x, qx, nx, t), quadraticAt(y, qy, ny, t))
      x = nx; y = ny; quadControl = [qx, qy]; cubicControl = null
    } else if (upper === 'A') {
      const [nx, ny] = pointAt(x, y, v[5]!, v[6]!, rel), arc = arcCenter(x, y, v[0]!, v[1]!, v[2]!, v[3]!, v[4]!, nx, ny)
      add(x, y); add(nx, ny)
      if (arc) {
        const { cx, cy, rx, ry, phi, theta, delta } = arc, cos = Math.cos(phi), sin = Math.sin(phi)
        const candidates = [Math.atan2(-ry * sin, rx * cos), Math.atan2(-ry * sin, rx * cos) + Math.PI, Math.atan2(ry * cos, rx * sin), Math.atan2(ry * cos, rx * sin) + Math.PI]
        for (const angle of candidates) if (onArc(angle, theta, delta)) add(cx + rx * Math.cos(angle) * cos - ry * Math.sin(angle) * sin, cy + rx * Math.cos(angle) * sin + ry * Math.sin(angle) * cos)
      }
      x = nx; y = ny; cubicControl = null; quadControl = null
    } else return null
    if (!['Q', 'T'].includes(upper)) quadControl = null
    if (!['C', 'S'].includes(upper)) cubicControl = null
    previous = cmd
  }
  if (!points.length) return null
  const xs = points.map((point) => point[0]), ys = points.map((point) => point[1]), left = Math.min(...xs), top = Math.min(...ys)
  return { x: left, y: top, width: Math.max(0, Math.max(...xs) - left), height: Math.max(0, Math.max(...ys) - top) }
}

export function boundsIntersect(a: GeometryBounds, b: GeometryBounds): boolean {
  return a.x <= b.x + b.width && a.x + a.width >= b.x && a.y <= b.y + b.height && a.y + a.height >= b.y
}

export function boundsContained(inner: GeometryBounds, outer: GeometryBounds): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height
}

/** Returns editable nodes only for M/L/H/V/Z path syntax; curves and arcs stay intact. */
export function linearPathNodes(d: string): LinearPathNode[] | null {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g) ?? []
  if (!tokens.length || tokens.some((token) => /^[a-zA-Z]$/.test(token) && !'MmLlHhVvZz'.includes(token))) return null
  const nodes: LinearPathNode[] = []
  let i = 0, command = '', x = 0, y = 0, move = true, closed = false
  const number = () => { const value = Number(tokens[i]); if (!Number.isFinite(value)) throw new Error('invalid'); i++; return value }
  try {
    while (i < tokens.length) {
      if (/^[a-zA-Z]$/.test(tokens[i]!)) command = tokens[i++]!
      if (!command) return null
      const upper = command.toUpperCase(), relative = command !== upper
      if (upper === 'Z') { closed = true; command = ''; continue }
      if (upper === 'M' || upper === 'L') {
        const nx = number(), ny = number()
        x = relative ? x + nx : nx; y = relative ? y + ny : ny
        nodes.push({ x, y })
        if (upper === 'M' && move) { command = relative ? 'l' : 'L'; move = false }
      } else if (upper === 'H') { const nx = number(); x = relative ? x + nx : nx; nodes.push({ x, y }) }
      else if (upper === 'V') { const ny = number(); y = relative ? y + ny : ny; nodes.push({ x, y }) }
      else return null
      closed = false
    }
  } catch { return null }
  return nodes.length > 0 && !closed ? nodes : null
}

export function serializeLinearPathNodes(nodes: LinearPathNode[]): string {
  return nodes.map((node, index) => `${index === 0 ? 'M' : 'L'} ${Number(node.x.toFixed(4))} ${Number(node.y.toFixed(4))}`).join(' ')
}

export function svgDashArray(dash: GraphicStrokeStyle['dash'], dashLength?: number, dashGap?: number): string | undefined {
  if (dash === 'solid') return undefined
  const length = dashLength ?? (dash === 'dotted' ? 1 : 6), gap = dashGap ?? (dash === 'dotted' ? 3 : 4)
  return `${length} ${gap}`
}
