import type { ComponentPort, ComponentRecord, ComponentRevision, SymbolDefinition } from './types'

export type RelayCoilKind = 'single' | 'double'

export interface RelayCoilDefinition {
  id: string
  kind: RelayCoilKind
  terminals: readonly string[]
  functionalRelationToOtherCoils: 'unknown'
  validationStatus: 'unvalidated'
}

export interface RelayContactGroupDefinition {
  id: string
  label: string
  terminals: readonly string[]
}

export interface CompositeRepresentationTemplate {
  id: string
  role: 'coil' | 'contact'
  label: string
  symbol: SymbolDefinition
  ports: ComponentPort[]
}

export interface AeronauticalRelayModel {
  id: string
  code: string
  name: string
  referencePage: 57 | 58
  coils: readonly RelayCoilDefinition[]
  contactGroups: readonly RelayContactGroupDefinition[]
  representations: readonly CompositeRepresentationTemplate[]
  record: ComponentRecord
}

function makePort(id: string, label: string, x: number, y: number): ComponentPort {
  return {
    id,
    name: label,
    label,
    x,
    y,
    domain: 'electrical_power',
    interfaceId: 'electrical_conductor_dc',
    role: 'pasivo',
    direction: 'passive',
    causality: 'unknown',
    referenceConvention: { positiveFlow: null, positiveEffort: null },
    variables: [],
    constraints: {},
    multiplicity: { min: 0, max: null },
    validation: 'not_validated',
  }
}

function makeSymbol(path: string, width = 90, height = 80): SymbolDefinition {
  return { width, height, path, level: 3, primitives: [], mirrorX: false, mirrorY: false }
}

const COIL_PATH = 'M 10 40 H 25 A 15 15 0 1 1 24.99 40 M 25 40 H 65 M 65 40 H 80 M 32 32 L 58 48'
const CONTACT_NO_PATH = 'M 10 40 H 32 M 58 40 H 80 M 32 40 L 56 26'
const CONTACT_SPDT_PATH = 'M 10 40 H 32 M 32 40 L 56 26 M 58 24 H 80 M 58 56 H 80 M 58 56 L 52 50'
const CONTACT_CONTACTOR_PATH = 'M 10 40 H 30 M 60 40 H 80 M 30 34 V 46 M 60 34 V 46 M 30 40 L 58 24'

function buildRelayRecord(
  id: string,
  code: string,
  name: string,
  referencePage: 57 | 58,
  symbol: SymbolDefinition,
  ports: ComponentPort[],
): ComponentRecord {
  const revisionId = `${id}@0.1.0`
  const revision: ComponentRevision = {
    revisionId,
    revision: 1,
    version: '0.1.0',
    createdAt: '2026-12-29T00:00:00.000Z',
    lifecycle: 'draft',
    code,
    name,
    family: 'Relé aeronáutico',
    domains: ['electrical_power'],
    ata: [],
    manufacturer: null,
    manufacturerReference: null,
    symbol,
    symbolVariants: [],
    ports,
    parameters: [],
    behavior: {
      modelId: null,
      version: null,
      kind: 'unknown',
      states: [],
      commands: [],
      observations: [],
      validation: 'unknown',
    },
    failures: [],
    applicability: [],
    validation: {
      graphics: 'draft',
      connectivity: 'draft',
      physics: 'unknown',
      references: [`SIMBOLOGÍA Y ESQUEMÁTICOS AERONÁUTICOS Rev.1, pág. ${referencePage}`],
    },
  }
  return { id, currentRevisionId: revisionId, revisions: [revision] }
}

const SINGLE_COIL: RelayCoilDefinition = {
  id: 'coil-1',
  kind: 'single',
  terminals: ['X1', 'X2'],
  functionalRelationToOtherCoils: 'unknown',
  validationStatus: 'unvalidated',
}

const DOUBLE_COILS: readonly RelayCoilDefinition[] = [
  {
    id: 'coil-1',
    kind: 'double',
    terminals: ['X1', 'X2'],
    functionalRelationToOtherCoils: 'unknown',
    validationStatus: 'unvalidated',
  },
  {
    id: 'coil-2',
    kind: 'double',
    terminals: ['Y1', 'Y2'],
    functionalRelationToOtherCoils: 'unknown',
    validationStatus: 'unvalidated',
  },
]

function coilRepresentation(): CompositeRepresentationTemplate {
  return {
    id: 'coil',
    role: 'coil',
    label: 'Bobina (X1/X2)',
    symbol: makeSymbol(COIL_PATH),
    ports: [makePort('X1', 'X1', 0, 40), makePort('X2', 'X2', 90, 40)],
  }
}

function spstContactRepresentation(id: string, label: string, t1: string, t2: string): CompositeRepresentationTemplate {
  return {
    id,
    role: 'contact',
    label,
    symbol: makeSymbol(CONTACT_NO_PATH),
    ports: [makePort(t1, t1, 0, 40), makePort(t2, t2, 90, 40)],
  }
}

function spdtContactRepresentation(
  id: string,
  label: string,
  common: string,
  nc: string,
  no: string,
): CompositeRepresentationTemplate {
  return {
    id,
    role: 'contact',
    label,
    symbol: makeSymbol(CONTACT_SPDT_PATH),
    ports: [makePort(common, common, 0, 40), makePort(nc, nc, 90, 24), makePort(no, no, 90, 56)],
  }
}

export const AERONAUTICAL_RELAY_MODELS: readonly AeronauticalRelayModel[] = [
  (() => {
    const reps = [coilRepresentation(), spstContactRepresentation('contact-a', 'Contacto SPST (A1/A2)', 'A1', 'A2')]
    return {
      id: 'aero.relay.spst',
      code: 'REL-SPST',
      name: 'Relé SPST aeronáutico',
      referencePage: 57,
      coils: [SINGLE_COIL],
      contactGroups: [{ id: 'A', label: 'Grupo A', terminals: ['A1', 'A2'] }],
      representations: reps,
      record: buildRelayRecord('aero.relay.spst', 'REL-SPST', 'Relé SPST aeronáutico', 57, reps[0].symbol, reps[0].ports),
    }
  })(),
  (() => {
    const reps = [
      coilRepresentation(),
      spstContactRepresentation('contact-a', 'Contacto A (A1/A2)', 'A1', 'A2'),
      spstContactRepresentation('contact-b', 'Contacto B (B1/B2)', 'B1', 'B2'),
    ]
    return {
      id: 'aero.relay.dpst',
      code: 'REL-DPST',
      name: 'Relé DPST aeronáutico',
      referencePage: 57,
      coils: [SINGLE_COIL],
      contactGroups: [
        { id: 'A', label: 'Grupo A', terminals: ['A1', 'A2'] },
        { id: 'B', label: 'Grupo B', terminals: ['B1', 'B2'] },
      ],
      representations: reps,
      record: buildRelayRecord('aero.relay.dpst', 'REL-DPST', 'Relé DPST aeronáutico', 57, reps[0].symbol, reps[0].ports),
    }
  })(),
  (() => {
    const reps = [coilRepresentation(), spdtContactRepresentation('contact-a', 'Contacto SPDT (A1/A2/A3)', 'A1', 'A2', 'A3')]
    return {
      id: 'aero.relay.spdt',
      code: 'REL-SPDT',
      name: 'Relé SPDT aeronáutico',
      referencePage: 57,
      coils: [SINGLE_COIL],
      contactGroups: [{ id: 'A', label: 'Grupo A', terminals: ['A1', 'A2', 'A3'] }],
      representations: reps,
      record: buildRelayRecord('aero.relay.spdt', 'REL-SPDT', 'Relé SPDT aeronáutico', 57, reps[0].symbol, reps[0].ports),
    }
  })(),
  (() => {
    const reps = [
      coilRepresentation(),
      spdtContactRepresentation('contact-a', 'Contacto A (A1/A2/A3)', 'A1', 'A2', 'A3'),
      spdtContactRepresentation('contact-b', 'Contacto B (B1/B2/B3)', 'B1', 'B2', 'B3'),
    ]
    return {
      id: 'aero.relay.dpdt',
      code: 'REL-DPDT',
      name: 'Relé DPDT aeronáutico',
      referencePage: 57,
      coils: [SINGLE_COIL],
      contactGroups: [
        { id: 'A', label: 'Grupo A', terminals: ['A1', 'A2', 'A3'] },
        { id: 'B', label: 'Grupo B', terminals: ['B1', 'B2', 'B3'] },
      ],
      representations: reps,
      record: buildRelayRecord('aero.relay.dpdt', 'REL-DPDT', 'Relé DPDT aeronáutico', 57, reps[0].symbol, reps[0].ports),
    }
  })(),
  (() => {
    const reps: CompositeRepresentationTemplate[] = [
      coilRepresentation(),
      {
        id: 'contact-heavy',
        role: 'contact',
        label: 'Contacto Heavy Duty (A1/A2)',
        symbol: makeSymbol(CONTACT_CONTACTOR_PATH),
        ports: [makePort('A1', 'A1', 0, 40), makePort('A2', 'A2', 90, 40)],
      },
    ]
    return {
      id: 'aero.relay.heavy-duty-contactor',
      code: 'REL-HDC',
      name: 'Contactor Heavy Duty aeronáutico',
      referencePage: 57,
      coils: [SINGLE_COIL],
      contactGroups: [{ id: 'A', label: 'Contacto principal', terminals: ['A1', 'A2'] }],
      representations: reps,
      record: buildRelayRecord('aero.relay.heavy-duty-contactor', 'REL-HDC', 'Contactor Heavy Duty aeronáutico', 57, reps[0].symbol, reps[0].ports),
    }
  })(),
  (() => {
    const reps = [coilRepresentation(), spdtContactRepresentation('contact-a', 'Contacto A (A1/A2/A3)', 'A1', 'A2', 'A3')]
    return {
      id: 'aero.relay.electromechanical-x1x2-a1a2a3',
      code: 'REL-EM-3',
      name: 'Relé electromecánico (X1/X2, A1/A2/A3)',
      referencePage: 58,
      coils: [SINGLE_COIL],
      contactGroups: [{ id: 'A', label: 'Grupo A', terminals: ['A1', 'A2', 'A3'] }],
      representations: reps,
      record: buildRelayRecord('aero.relay.electromechanical-x1x2-a1a2a3', 'REL-EM-3', 'Relé electromecánico (X1/X2, A1/A2/A3)', 58, reps[0].symbol, reps[0].ports),
    }
  })(),
  (() => {
    const reps = [
      coilRepresentation(),
      spdtContactRepresentation('contact-a', 'Contacto A (A1/A2/A3)', 'A1', 'A2', 'A3'),
      spdtContactRepresentation('contact-b', 'Contacto B (B1/B2/B3)', 'B1', 'B2', 'B3'),
      spdtContactRepresentation('contact-c', 'Contacto C (C1/C2/C3)', 'C1', 'C2', 'C3'),
      spdtContactRepresentation('contact-d', 'Contacto D (D1/D2/D3)', 'D1', 'D2', 'D3'),
    ]
    return {
      id: 'aero.relay.multipolar-4pdt',
      code: 'REL-MP-4',
      name: 'Relé multipolar 4 grupos (X1/X2, A–D)',
      referencePage: 58,
      coils: [SINGLE_COIL],
      contactGroups: [
        { id: 'A', label: 'Grupo A', terminals: ['A1', 'A2', 'A3'] },
        { id: 'B', label: 'Grupo B', terminals: ['B1', 'B2', 'B3'] },
        { id: 'C', label: 'Grupo C', terminals: ['C1', 'C2', 'C3'] },
        { id: 'D', label: 'Grupo D', terminals: ['D1', 'D2', 'D3'] },
      ],
      representations: reps,
      record: buildRelayRecord('aero.relay.multipolar-4pdt', 'REL-MP-4', 'Relé multipolar 4 grupos (X1/X2, A–D)', 58, reps[0].symbol, reps[0].ports),
    }
  })(),
]

export const BOEING_WDM_COIL_PATH =
  'M 25 30 A 5 5 0 0 0 25 40 M 25 40 A 5 5 0 0 0 25 50 M 25 40 H 48 M 25 30 H 90 M 25 50 H 90'

export const BOEING_WDM_COIL_MECHANICAL_ANCHOR = { x: 36, y: 40 } as const

export function createBoeingWdmCoilRepresentation(options?: {
  topLabel?: string
  bottomLabel?: string
}): CompositeRepresentationTemplate {
  const topLabel = options?.topLabel ?? 'X1'
  const bottomLabel = options?.bottomLabel ?? 'X2'
  return {
    id: 'coil',
    role: 'coil',
    label: `Bobina Boeing WDM (${topLabel}/${bottomLabel})`,
    symbol: makeSymbol(BOEING_WDM_COIL_PATH, 90, 80),
    ports: [makePort(topLabel, topLabel, 90, 30), makePort(bottomLabel, bottomLabel, 90, 50)],
  }
}

function contactGroupName(index: number): string {
  return index < 26 ? String.fromCharCode(65 + index) : `G${index + 1}`
}

export interface BoeingWdmContactGroupOptions {
  groupId?: string
  side?: 'left' | 'right'
  pinLabels?: {
    rest?: string
    common?: string
    energized?: string
  }
}

export interface BoeingWdmContactGroupTemplate extends CompositeRepresentationTemplate {
  mechanicalAnchor: { x: number; y: number }
  side: 'left' | 'right'
}

/**
 * Anclaje mecánico sobre el centro de la cuchilla (`y = 22`).
 * Nota de trazado: la línea discontinua de acoplamiento parte desde la bobina
 * en `x = 36` (`BOEING_WDM_COIL_MECHANICAL_ANCHOR`) hacia el centro de la cuchilla
 * del grupo (`x = 31` en `side: 'right'` con offset de `-5`, o `x = 59` en `side: 'left'`).
 */
export function getBoeingWdmContactGroupMechanicalAnchor(side: 'left' | 'right' = 'right'): { x: number; y: number } {
  return side === 'left' ? { x: 59, y: 22 } : { x: 31, y: 22 }
}

export function createBoeingWdmContactGroupRepresentation(
  options?: BoeingWdmContactGroupOptions,
): BoeingWdmContactGroupTemplate {
  const groupId = options?.groupId ?? 'A'
  const side = options?.side ?? 'right'
  const restLabel = options?.pinLabels?.rest ?? `${groupId}3`
  const commonLabel = options?.pinLabels?.common ?? `${groupId}2`
  const energizedLabel = options?.pinLabels?.energized ?? `${groupId}1`
  const portX = side === 'left' ? 0 : 90
  const path =
    side === 'left'
      ? 'M 0 14 H 48 M 56 14 A 4 4 0 1 0 48 14 A 4 4 0 1 0 56 14 M 0 30 H 64 M 72 30 A 4 4 0 1 0 64 30 A 4 4 0 1 0 72 30 M 64.8 27.6 L 52 18 M 0 46 H 48'
      : 'M 42 14 H 90 M 42 14 A 4 4 0 1 0 34 14 A 4 4 0 1 0 42 14 M 26 30 H 90 M 26 30 A 4 4 0 1 0 18 30 A 4 4 0 1 0 26 30 M 25.2 27.6 L 38 18 M 42 46 H 90'
  const trianglePoints = side === 'left' ? [48, 46, 56, 46, 52, 39] : [34, 46, 42, 46, 38, 39]
  const symbol = makeSymbol(path, 90, 60)
  symbol.primitives = [
    {
      id: `${groupId.toLowerCase()}-energized-triangle`,
      type: 'polyline',
      points: trianglePoints,
      closed: true,
      stroke: {
        width: 1.5,
        color: '#111827',
        dash: 'solid',
        lineCap: 'round',
        lineJoin: 'round',
        fill: '#111827',
        fillOpacity: 1,
      },
    },
  ]

  return {
    id: `contact-${groupId.toLowerCase()}`,
    role: 'contact',
    label: `Contacto ${groupId} (${energizedLabel}/${commonLabel}/${restLabel})`,
    side,
    mechanicalAnchor: getBoeingWdmContactGroupMechanicalAnchor(side),
    symbol,
    ports: [
      makePort(restLabel, restLabel, portX, 14),
      makePort(commonLabel, commonLabel, portX, 30),
      makePort(energizedLabel, energizedLabel, portX, 46),
    ],
  }
}

export type BoeingWdmLruBorderStyle = 'complete' | 'incomplete-z-left' | 'incomplete-z-right'

export interface BoeingWdmCompositeRelayOptions {
  id: string
  code: string
  name: string
  contactGroupCount: number
  coilTopLabel?: string
  coilBottomLabel?: string
  contactSide?: 'left' | 'right'
  lruBorder?: BoeingWdmLruBorderStyle
  validationStatus?: 'unvalidated'
}

export interface BoeingWdmCompositeRelayTemplate {
  id: string
  code: string
  name: string
  contactGroupCount: number
  lruBorder: BoeingWdmLruBorderStyle
  mechanicalAxisX: number
  mechanicalLinkSubpathId: string
  symbol: SymbolDefinition
  ports: ComponentPort[]
  record: ComponentRecord
}

function translateSvgPath(path: string, dx: number, dy: number): string {
  return path.replace(
    /([ML])\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)|([HV])\s*(-?\d+(?:\.\d+)?)|A\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(\d+)\s+(\d+)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g,
    (match, ml, x, y, hv, v, rx, ry, rot, large, sweep, ax, ay) => {
      if (ml) return `${ml} ${Number(x) + dx} ${Number(y) + dy}`
      if (hv === 'H') return `H ${Number(v) + dx}`
      if (hv === 'V') return `V ${Number(v) + dy}`
      if (rx) return `A ${rx} ${ry} ${rot} ${large} ${sweep} ${Number(ax) + dx} ${Number(ay) + dy}`
      return match
    },
  )
}

function buildLruBorderPath(style: BoeingWdmLruBorderStyle, width: number, height: number): string {
  const left = 4
  const right = width - 4
  const top = 4
  const bottom = height - 4
  const midY = Math.round(height / 2)
  if (style === 'incomplete-z-left') {
    return `M ${left} ${top} H ${right} V ${bottom} H ${left} M ${left} ${top} V ${midY - 8} L ${left + 5} ${midY} L ${left - 2} ${midY + 6} L ${left} ${midY + 10} V ${bottom}`
  }
  if (style === 'incomplete-z-right') {
    return `M ${left} ${top} H ${right} M ${left} ${top} V ${bottom} H ${right} M ${right} ${top} V ${midY - 8} L ${right - 5} ${midY} L ${right + 2} ${midY + 6} L ${right} ${midY + 10} V ${bottom}`
  }
  return `M ${left} ${top} H ${right} V ${bottom} H ${left} Z`
}

/**
 * Ensambla un relé Boeing WDM completo (N grupos de contactos + bobina Opción A)
 * con una única línea discontinua vertical no conductora (`x = 36`) y contorno LRU.
 * No debe combinarse `incomplete-z-left` con `contactSide: 'left'` ni
 * `incomplete-z-right` con `contactSide: 'right'` para evitar que el corte Z
 * cruce los conductores de terminales.
 * Nota de tema (ADR-013): los colores hexadecimales `#111827` cumplen `schema.json`
 * y pueden mapearse a token de trazo claro en tema oscuro al renderizar.
 */
export function createBoeingWdmCompositeRelayRepresentation(
  options: BoeingWdmCompositeRelayOptions,
): BoeingWdmCompositeRelayTemplate {
  const safeCount = Number.isFinite(options.contactGroupCount) ? options.contactGroupCount : 1
  const count = Math.max(1, Math.floor(safeCount))
  const side = options.contactSide ?? 'right'
  const lruBorder = options.lruBorder ?? 'complete'
  if (
    (lruBorder === 'incomplete-z-left' && side === 'left') ||
    (lruBorder === 'incomplete-z-right' && side === 'right')
  ) {
    throw new Error(`El borde LRU '${lruBorder}' no es compatible con contactSide '${side}' porque cruza los terminales.`)
  }
  const width = 90
  const topMargin = 10
  const groupHeight = 60
  const coilHeight = 80
  const bottomMargin = 10
  const height = topMargin + count * groupHeight + coilHeight + bottomMargin
  const coilY = topMargin + count * groupHeight

  const coilRep = createBoeingWdmCoilRepresentation({
    topLabel: options.coilTopLabel,
    bottomLabel: options.coilBottomLabel,
  })

  const pathParts: string[] = []
  const primitives: SymbolDefinition['primitives'] = []
  const ports: ComponentPort[] = []

  for (let i = 0; i < count; i += 1) {
    const group = contactGroupName(i)
    const yOffset = topMargin + i * groupHeight
    const groupRep = createBoeingWdmContactGroupRepresentation({
      groupId: group,
      side,
      pinLabels: { energized: `${group}1`, common: `${group}2`, rest: `${group}3` },
    })
    pathParts.push(translateSvgPath(groupRep.symbol.path, 0, yOffset))
    for (const prim of groupRep.symbol.primitives) {
      primitives.push({
        ...prim,
        points: prim.points.map((val, idx) => (idx % 2 === 1 ? val + yOffset : val)),
      })
    }
    for (const p of groupRep.ports) {
      ports.push({ ...p, y: p.y + yOffset })
    }
  }

  pathParts.push(translateSvgPath(coilRep.symbol.path, 0, coilY))
  for (const p of coilRep.ports) {
    ports.push({ ...p, y: p.y + coilY })
  }

  const mechanicalAxisX = BOEING_WDM_COIL_MECHANICAL_ANCHOR.x
  const firstAnchorY = topMargin + 22
  const coilAnchorY = coilY + BOEING_WDM_COIL_MECHANICAL_ANCHOR.y
  const mechanicalLinkSubpathId = `${options.id}-mechanical-link`
  const lruBorderSubpathId = `${options.id}-lru-border`

  const symbol: SymbolDefinition = {
    width,
    height,
    path: pathParts.join(' '),
    level: 3,
    primitives,
    pathSubpaths: [
      {
        id: mechanicalLinkSubpathId,
        d: `M ${mechanicalAxisX} ${firstAnchorY} V ${coilAnchorY}`,
        offsetX: 0,
        offsetY: 0,
        stroke: {
          width: 1.2,
          color: '#111827',
          dash: 'dashed',
          dashLength: 4,
          dashGap: 3,
          lineCap: 'butt',
          lineJoin: 'miter',
        },
      },
      {
        id: lruBorderSubpathId,
        d: buildLruBorderPath(lruBorder, width, height),
        offsetX: 0,
        offsetY: 0,
        stroke: {
          width: 2.5,
          color: '#111827',
          dash: 'solid',
          lineCap: 'square',
          lineJoin: 'miter',
        },
      },
    ],
    mirrorX: false,
    mirrorY: false,
  }

  const record = buildRelayRecord(options.id, options.code, options.name, 58, symbol, ports)
  record.revisions[0].validation = {
    graphics: 'draft',
    connectivity: 'draft',
    physics: 'unknown',
    references: [
      `Boeing WDM Ensamblado Compuesto (${count} grupo(s), borde LRU: ${lruBorder}, anclaje mecánico x=${mechanicalAxisX})`,
      `Estado documental: ${options.validationStatus ?? 'unvalidated'}`,
    ],
  }

  return {
    id: options.id,
    code: options.code,
    name: options.name,
    contactGroupCount: count,
    lruBorder,
    mechanicalAxisX,
    mechanicalLinkSubpathId,
    symbol,
    ports,
    record,
  }
}

export const BOEING_WDM_COMPOSITE_TEMPLATES: readonly BoeingWdmCompositeRelayTemplate[] = [
  createBoeingWdmCompositeRelayRepresentation({
    id: 'boeing.wdm.composite.k2',
    code: 'WDM-K2',
    name: 'Relé Boeing WDM K2 (1 grupo A)',
    contactGroupCount: 1,
    coilTopLabel: 'X1',
    coilBottomLabel: 'X2',
    lruBorder: 'complete',
    validationStatus: 'unvalidated',
  }),
  createBoeingWdmCompositeRelayRepresentation({
    id: 'boeing.wdm.composite.r352',
    code: 'WDM-R352',
    name: 'Relé Boeing WDM R352 (2 grupos A–B)',
    contactGroupCount: 2,
    coilTopLabel: 'X2',
    coilBottomLabel: 'X1',
    lruBorder: 'incomplete-z-left',
    validationStatus: 'unvalidated',
  }),
  createBoeingWdmCompositeRelayRepresentation({
    id: 'boeing.wdm.composite.r276',
    code: 'WDM-R276',
    name: 'Relé Boeing WDM R276 (4 grupos A–D)',
    contactGroupCount: 4,
    coilTopLabel: 'X1',
    coilBottomLabel: 'X2',
    lruBorder: 'complete',
    validationStatus: 'unvalidated',
  }),
]

export function createParametricWdmRelayModel(params: {
  id: string
  code: string
  name: string
  contactGroupCount: number
  coilTopLabel?: string
  coilBottomLabel?: string
  contactSide?: 'left' | 'right'
  validationStatus?: 'unvalidated'
}): AeronauticalRelayModel {
  const safeCount = Number.isFinite(params.contactGroupCount) ? params.contactGroupCount : 1
  const count = Math.max(1, Math.floor(safeCount))
  const coilRep = createBoeingWdmCoilRepresentation({
    topLabel: params.coilTopLabel,
    bottomLabel: params.coilBottomLabel,
  })
  const contactGroups: RelayContactGroupDefinition[] = []
  const contactReps: CompositeRepresentationTemplate[] = []
  for (let i = 0; i < count; i += 1) {
    const group = contactGroupName(i)
    const terminals = [`${group}1`, `${group}2`, `${group}3`] as const
    contactGroups.push({ id: group, label: `Grupo ${group}`, terminals })
    contactReps.push(
      createBoeingWdmContactGroupRepresentation({
        groupId: group,
        side: params.contactSide ?? 'right',
        pinLabels: { energized: terminals[0], common: terminals[1], rest: terminals[2] },
      }),
    )
  }
  const representations = [coilRep, ...contactReps]
  const record = buildRelayRecord(params.id, params.code, params.name, 58, coilRep.symbol, coilRep.ports)
  record.revisions[0].validation = {
    graphics: 'draft',
    connectivity: 'draft',
    physics: 'unknown',
    references: [
      'Boeing WDM Bobina Opción A (90×80, anclaje mecánico (36, 40), puertos (90, 30) y (90, 50))',
      `Estado documental: ${params.validationStatus ?? 'unvalidated'}`,
    ],
  }
  return {
    id: params.id,
    code: params.code,
    name: params.name,
    referencePage: 58,
    coils: [
      {
        id: 'coil-1',
        kind: 'single',
        terminals: [params.coilTopLabel ?? 'X1', params.coilBottomLabel ?? 'X2'],
        functionalRelationToOtherCoils: 'unknown',
        validationStatus: params.validationStatus ?? 'unvalidated',
      },
    ],
    contactGroups,
    representations,
    record,
  }
}

export const BOEING_WDM_RELAY_MODELS: readonly AeronauticalRelayModel[] = [
  createParametricWdmRelayModel({
    id: 'boeing.wdm.relay.k2',
    code: 'WDM-K2',
    name: 'Relé Boeing WDM K2 (1 grupo A)',
    contactGroupCount: 1,
    coilTopLabel: 'X1',
    coilBottomLabel: 'X2',
    validationStatus: 'unvalidated',
  }),
  createParametricWdmRelayModel({
    id: 'boeing.wdm.relay.r352',
    code: 'WDM-R352',
    name: 'Relé Boeing WDM R352 (2 grupos A–B)',
    contactGroupCount: 2,
    coilTopLabel: 'X2',
    coilBottomLabel: 'X1',
    validationStatus: 'unvalidated',
  }),
  createParametricWdmRelayModel({
    id: 'boeing.wdm.relay.r276',
    code: 'WDM-R276',
    name: 'Relé Boeing WDM R276 (4 grupos A–D)',
    contactGroupCount: 4,
    coilTopLabel: 'X1',
    coilBottomLabel: 'X2',
    validationStatus: 'unvalidated',
  }),
]

export function createDoubleCoilRelayStructure(
  id: string,
  code: string,
  name: string,
  contactGroups: readonly RelayContactGroupDefinition[],
): Omit<AeronauticalRelayModel, 'representations'> {
  return {
    id,
    code,
    name,
    referencePage: 58,
    coils: DOUBLE_COILS,
    contactGroups,
    record: buildRelayRecord(id, code, name, 58, makeSymbol(''), []),
  }
}
