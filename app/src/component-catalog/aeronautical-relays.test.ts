import { describe, expect, it } from 'vitest'
import { dia } from '@joint/core'
import {
  AERONAUTICAL_RELAY_MODELS,
  BOEING_WDM_COIL_MECHANICAL_ANCHOR,
  BOEING_WDM_COIL_PATH,
  BOEING_WDM_COMPOSITE_TEMPLATES,
  BOEING_WDM_RELAY_MODELS,
  createBoeingWdmCompositeRelayRepresentation,
  createBoeingWdmContactGroupRepresentation,
  createDoubleCoilRelayStructure,
  createParametricWdmRelayModel,
  getBoeingWdmContactGroupMechanicalAnchor,
} from './aeronautical-relays'
import { assertValidCatalog } from './catalog'
import {
  findRelatedDeviceInstances,
  parseProjectJson,
  type ComponentInstance,
  type ProjectDocument,
} from '../domain'

describe('Biblioteca de relés aeronáuticos y componentes compuestos (Fase 2.1)', () => {
  it('incluye los 7 modelos gráficos de relés de las páginas 57 y 58 con terminales etiquetados', () => {
    expect(AERONAUTICAL_RELAY_MODELS).toHaveLength(7)
    const ids = AERONAUTICAL_RELAY_MODELS.map((m) => m.id)
    expect(ids).toEqual([
      'aero.relay.spst',
      'aero.relay.dpst',
      'aero.relay.spdt',
      'aero.relay.dpdt',
      'aero.relay.heavy-duty-contactor',
      'aero.relay.electromechanical-x1x2-a1a2a3',
      'aero.relay.multipolar-4pdt',
    ])

    const multipolar = AERONAUTICAL_RELAY_MODELS.find((m) => m.id === 'aero.relay.multipolar-4pdt')!
    expect(multipolar.coils[0].terminals).toEqual(['X1', 'X2'])
    expect(multipolar.contactGroups.map((g) => g.terminals)).toEqual([
      ['A1', 'A2', 'A3'],
      ['B1', 'B2', 'B3'],
      ['C1', 'C2', 'C3'],
      ['D1', 'D2', 'D3'],
    ])
    expect(multipolar.representations).toHaveLength(5)
  })

  it('modela relé de bobina simple (X1/X2) y bobina doble (X1/X2, Y1/Y2) sin inventar comportamiento', () => {
    const spst = AERONAUTICAL_RELAY_MODELS.find((m) => m.id === 'aero.relay.spst')!
    expect(spst.coils).toHaveLength(1)
    expect(spst.coils[0].kind).toBe('single')
    expect(spst.coils[0].terminals).toEqual(['X1', 'X2'])

    const doubleCoil = createDoubleCoilRelayStructure(
      'aero.relay.double-coil-test',
      'REL-DC-2',
      'Relé doble bobina',
      [{ id: 'A', label: 'Grupo A', terminals: ['A1', 'A2', 'A3'] }],
    )
    expect(doubleCoil.coils).toHaveLength(2)
    expect(doubleCoil.coils[0].terminals).toEqual(['X1', 'X2'])
    expect(doubleCoil.coils[1].terminals).toEqual(['Y1', 'Y2'])
    expect(doubleCoil.coils[0].functionalRelationToOtherCoils).toBe('unknown')
    expect(doubleCoil.coils[1].validationStatus).toBe('unvalidated')
    expect(doubleCoil.record.revisions[0].symbol.path).toBe('')
  })

  it('permite insertar bobina y contactos en JointJS compartiendo deviceInstanceId en distintas hojas sin crear cables ficticios', () => {
    const spdt = AERONAUTICAL_RELAY_MODELS.find((m) => m.id === 'aero.relay.spdt')!
    const coilRep = spdt.representations[0]
    const contactRep = spdt.representations[1]

    const graphSheet1 = new dia.Graph()
    const graphSheet2 = new dia.Graph()

    const coilCell = new dia.Element({
      type: 'standard.Path',
      id: 'cell-k2-coil',
      position: { x: 100, y: 120 },
      size: { width: coilRep.symbol.width, height: coilRep.symbol.height },
      ports: {
        items: coilRep.ports.map((p) => ({ id: p.id, group: 'terminal' })),
      },
      componentData: {
        definitionId: spdt.id,
        definitionRevisionId: spdt.record.currentRevisionId,
        tag: 'K2',
        deviceInstanceId: 'dev-k2',
        symbolUseId: 'use-k2-coil',
        representationRole: 'coil',
        representationId: coilRep.id,
      },
    })

    const contactCell = new dia.Element({
      type: 'standard.Path',
      id: 'cell-k2-contact-a',
      position: { x: 300, y: 200 },
      size: { width: contactRep.symbol.width, height: contactRep.symbol.height },
      ports: {
        items: contactRep.ports.map((p) => ({ id: p.id, group: 'terminal' })),
      },
      componentData: {
        definitionId: spdt.id,
        definitionRevisionId: spdt.record.currentRevisionId,
        tag: 'K2',
        deviceInstanceId: 'dev-k2',
        symbolUseId: 'use-k2-contact-a',
        representationRole: 'contact',
        representationId: contactRep.id,
      },
    })

    graphSheet1.addCell(coilCell)
    graphSheet2.addCell(contactCell)

    // Move and rotate contact preserving terminals
    contactCell.position(360, 240)
    contactCell.rotate(90)
    expect(contactCell.angle()).toBe(90)
    expect(contactCell.getPorts().map((p) => p.id)).toEqual(['A1', 'A2', 'A3'])

    const coilInstance: ComponentInstance = {
      id: 'cell-k2-coil',
      definitionId: spdt.id,
      definitionRevisionId: spdt.record.currentRevisionId,
      tag: 'K2',
      x: 100,
      y: 120,
      rotation: 0,
      propertyOverrides: {},
      deviceInstanceId: 'dev-k2',
      symbolUseId: 'use-k2-coil',
      representationRole: 'coil',
      representationId: coilRep.id,
    }
    const contactInstance: ComponentInstance = {
      id: 'cell-k2-contact-a',
      definitionId: spdt.id,
      definitionRevisionId: spdt.record.currentRevisionId,
      tag: 'K2',
      x: 360,
      y: 240,
      rotation: 90,
      propertyOverrides: {},
      deviceInstanceId: 'dev-k2',
      symbolUseId: 'use-k2-contact-a',
      representationRole: 'contact',
      representationId: contactRep.id,
    }

    const related = findRelatedDeviceInstances([coilInstance, contactInstance], 'dev-k2')
    expect(related).toHaveLength(2)
    expect(related.map((r) => r.symbolUseId)).toEqual(['use-k2-coil', 'use-k2-contact-a'])

    const project: ProjectDocument = {
      schemaVersion: 1,
      id: 'proj-relays',
      title: 'Proyecto Relés',
      sheets: [
        { id: 'sheet-1', name: 'Hoja 1', pageSize: { width: 800, height: 600 } },
        { id: 'sheet-2', name: 'Hoja 2', pageSize: { width: 800, height: 600 } },
      ],
      activeSheetId: 'sheet-1',
      graph: graphSheet1.toJSON(),
      componentInstances: [coilInstance],
      connections: [],
      technicalReferences: [],
      sheetGraphs: {
        'sheet-1': graphSheet1.toJSON(),
        'sheet-2': graphSheet2.toJSON(),
      },
      sheetConnections: { 'sheet-1': [], 'sheet-2': [] },
      sheetComponentInstances: {
        'sheet-1': [coilInstance],
        'sheet-2': [contactInstance],
      },
    }

    const restored = parseProjectJson(JSON.stringify(project))
    expect(restored.connections).toEqual([])
    expect(restored.componentInstances[0].deviceInstanceId).toBe('dev-k2')
    expect(restored.componentInstances[0].definitionRevisionId).toBe(spdt.record.currentRevisionId)
    expect(restored.sheetComponentInstances?.['sheet-2']?.[0].symbolUseId).toBe('use-k2-contact-a')
  })

  it('mantiene compatibilidad con proyectos anteriores sin deviceInstanceId ni symbolUseId', () => {
    const graph = new dia.Graph()
    graph.addCell(new dia.Element({ type: 'standard.Path', id: 'legacy-r1', componentData: { definitionId: 'resistor' } }))
    const legacyProject = {
      schemaVersion: 1,
      id: 'legacy-proj',
      title: 'Proyecto anterior',
      sheets: [{ id: 'sheet-1', name: 'Hoja 1', pageSize: { width: 800, height: 600 } }],
      activeSheetId: 'sheet-1',
      graph: graph.toJSON(),
      componentInstances: [
        {
          id: 'legacy-r1',
          definitionId: 'resistor',
          tag: 'R1',
          x: 50,
          y: 50,
          rotation: 0,
          propertyOverrides: {},
        },
      ],
      connections: [],
      technicalReferences: [],
    }
    const parsed = parseProjectJson(JSON.stringify(legacyProject))
    expect(parsed.componentInstances[0].deviceInstanceId).toBeUndefined()
    expect(parsed.componentInstances[0].symbolUseId).toBeUndefined()
  })

  it('define la bobina Boeing WDM Opción A (90x80) con puertos configurables, N grupos de contactos y validación Ajv', () => {
    expect(BOEING_WDM_COIL_PATH).toBe(
      'M 25 30 A 5 5 0 0 0 25 40 M 25 40 A 5 5 0 0 0 25 50 M 25 40 H 48 M 25 30 H 90 M 25 50 H 90',
    )
    expect(BOEING_WDM_COIL_MECHANICAL_ANCHOR).toEqual({ x: 36, y: 40 })

    const r352 = BOEING_WDM_RELAY_MODELS.find((m) => m.id === 'boeing.wdm.relay.r352')!
    expect(r352.representations[0].ports.map((p) => ({ id: p.id, x: p.x, y: p.y }))).toEqual([
      { id: 'X2', x: 90, y: 30 },
      { id: 'X1', x: 90, y: 50 },
    ])
    expect(r352.contactGroups.map((g) => g.id)).toEqual(['A', 'B'])

    const r276 = BOEING_WDM_RELAY_MODELS.find((m) => m.id === 'boeing.wdm.relay.r276')!
    expect(r276.representations[0].ports.map((p) => ({ id: p.id, x: p.x, y: p.y }))).toEqual([
      { id: 'X1', x: 90, y: 30 },
      { id: 'X2', x: 90, y: 50 },
    ])
    expect(r276.contactGroups.map((g) => g.id)).toEqual(['A', 'B', 'C', 'D'])

    const sixGroup = createParametricWdmRelayModel({
      id: 'boeing.wdm.relay.six',
      code: 'WDM-6G',
      name: 'Relé WDM 6 grupos',
      contactGroupCount: 6,
    })
    expect(sixGroup.contactGroups.map((g) => g.id)).toEqual(['A', 'B', 'C', 'D', 'E', 'F'])
    expect(sixGroup.representations).toHaveLength(7)

    const k2 = BOEING_WDM_RELAY_MODELS.find((m) => m.id === 'boeing.wdm.relay.k2')!
    expect(k2.contactGroups.map((g) => g.id)).toEqual(['A'])
    expect(k2.representations).toHaveLength(2)
    expect(k2.representations[0].ports.map((p) => ({ id: p.id, x: p.x, y: p.y }))).toEqual([
      { id: 'X1', x: 90, y: 30 },
      { id: 'X2', x: 90, y: 50 },
    ])
    expect(
      k2.representations[0].ports.some(
        (p) => p.x === BOEING_WDM_COIL_MECHANICAL_ANCHOR.x && p.y === BOEING_WDM_COIL_MECHANICAL_ANCHOR.y,
      ),
    ).toBe(false)

    const over26 = createParametricWdmRelayModel({
      id: 'boeing.wdm.relay.over26',
      code: 'WDM-27G',
      name: 'Relé WDM 27 grupos',
      contactGroupCount: 27,
      validationStatus: 'unvalidated',
    })
    expect(over26.contactGroups).toHaveLength(27)
    expect(over26.contactGroups[26].id).toBe('G27')

    const zeroGroup = createParametricWdmRelayModel({
      id: 'boeing.wdm.relay.zero',
      code: 'WDM-0',
      name: 'Relé WDM 0',
      contactGroupCount: 0,
    })
    expect(zeroGroup.contactGroups).toHaveLength(1)

    const nanGroup = createParametricWdmRelayModel({
      id: 'boeing.wdm.relay.nan',
      code: 'WDM-NAN',
      name: 'Relé WDM NaN',
      contactGroupCount: Number.NaN,
    })
    expect(nanGroup.contactGroups).toHaveLength(1)

    expect(() =>
      assertValidCatalog({
        schemaVersion: 1,
        catalogId: 'boeing-wdm-test',
        components: BOEING_WDM_RELAY_MODELS.map((m) => m.record),
      }),
    ).not.toThrow()
  })

  it('genera grupos de contactos SPDT Boeing WDM (90x60) para side left y right con anclaje mecánico fuera de ports', () => {
    const rightGroup = createBoeingWdmContactGroupRepresentation({
      groupId: 'A',
      side: 'right',
      pinLabels: { rest: 'A3', common: 'A2', energized: 'A1' },
    })
    expect(rightGroup.symbol.width).toBe(90)
    expect(rightGroup.symbol.height).toBe(60)
    expect(rightGroup.mechanicalAnchor).toEqual(getBoeingWdmContactGroupMechanicalAnchor('right'))
    expect(rightGroup.ports.map((p) => ({ id: p.id, x: p.x, y: p.y }))).toEqual([
      { id: 'A3', x: 90, y: 14 },
      { id: 'A2', x: 90, y: 30 },
      { id: 'A1', x: 90, y: 46 },
    ])
    expect(
      rightGroup.ports.some(
        (p) => p.x === rightGroup.mechanicalAnchor.x && p.y === rightGroup.mechanicalAnchor.y,
      ),
    ).toBe(false)

    const leftGroup = createBoeingWdmContactGroupRepresentation({
      groupId: 'B',
      side: 'left',
      pinLabels: { rest: 'B3', common: 'B2', energized: 'B1' },
    })
    expect(leftGroup.symbol.width).toBe(90)
    expect(leftGroup.symbol.height).toBe(60)
    expect(leftGroup.mechanicalAnchor).toEqual(getBoeingWdmContactGroupMechanicalAnchor('left'))
    expect(leftGroup.ports.map((p) => ({ id: p.id, x: p.x, y: p.y }))).toEqual([
      { id: 'B3', x: 0, y: 14 },
      { id: 'B2', x: 0, y: 30 },
      { id: 'B1', x: 0, y: 46 },
    ])
    expect(
      leftGroup.ports.some(
        (p) => p.x === leftGroup.mechanicalAnchor.x && p.y === leftGroup.mechanicalAnchor.y,
      ),
    ).toBe(false)

    expect(rightGroup.symbol.primitives).toHaveLength(1)
    expect(rightGroup.symbol.primitives[0].points).toEqual([34, 46, 42, 46, 38, 39])
    expect(rightGroup.symbol.primitives[0].stroke?.fill).toBe('#111827')
    expect(rightGroup.symbol.primitives[0].stroke?.fillOpacity).toBe(1)

    expect(leftGroup.symbol.primitives).toHaveLength(1)
    expect(leftGroup.symbol.primitives[0].points).toEqual([48, 46, 56, 46, 52, 39])
    expect(leftGroup.symbol.primitives[0].stroke?.fill).toBe('#111827')

    const leftModel = createParametricWdmRelayModel({
      id: 'boeing.wdm.relay.left-side',
      code: 'WDM-LEFT',
      name: 'Relé WDM izquierda',
      contactGroupCount: 2,
      contactSide: 'left',
    })
    expect(leftModel.representations[1].ports.every((p) => p.x === 0)).toBe(true)

    expect(() =>
      assertValidCatalog({
        schemaVersion: 1,
        catalogId: 'boeing-wdm-contacts-test',
        components: [
          {
            id: 'boeing.wdm.contact.right',
            currentRevisionId: 'boeing.wdm.contact.right@0.1.0',
            revisions: [
              {
                ...BOEING_WDM_RELAY_MODELS[0].record.revisions[0],
                revisionId: 'boeing.wdm.contact.right@0.1.0',
                symbol: rightGroup.symbol,
                ports: rightGroup.ports,
              },
            ],
          },
          {
            id: 'boeing.wdm.contact.left',
            currentRevisionId: 'boeing.wdm.contact.left@0.1.0',
            revisions: [
              {
                ...BOEING_WDM_RELAY_MODELS[0].record.revisions[0],
                revisionId: 'boeing.wdm.contact.left@0.1.0',
                symbol: leftGroup.symbol,
                ports: leftGroup.ports,
              },
            ],
          },
        ],
      }),
    ).not.toThrow()
  })

  it('ensambla relés compuestos Boeing WDM K2 (5 puertos), R352 (8 puertos), R276 (14 puertos) y N=6 (20 puertos) con enlace mecánico único y bordes LRU', () => {
    const k2 = BOEING_WDM_COMPOSITE_TEMPLATES.find((t) => t.id === 'boeing.wdm.composite.k2')!
    const r352 = BOEING_WDM_COMPOSITE_TEMPLATES.find((t) => t.id === 'boeing.wdm.composite.r352')!
    const r276 = BOEING_WDM_COMPOSITE_TEMPLATES.find((t) => t.id === 'boeing.wdm.composite.r276')!
    const sixGroups = createBoeingWdmCompositeRelayRepresentation({
      id: 'boeing.wdm.composite.n6',
      code: 'WDM-N6',
      name: 'Relé WDM 6 grupos',
      contactGroupCount: 6,
      contactSide: 'left',
      lruBorder: 'incomplete-z-right',
    })

    expect(k2.ports).toHaveLength(5)
    expect(r352.ports).toHaveLength(8)
    expect(r276.ports).toHaveLength(14)
    expect(sixGroups.ports).toHaveLength(20)

    expect(k2.symbol.height).toBe(160)
    expect(r352.symbol.height).toBe(220)
    expect(r276.symbol.height).toBe(340)
    expect(sixGroups.symbol.height).toBe(460)

    for (const template of [k2, r352, r276, sixGroups]) {
      expect(template.mechanicalAxisX).toBe(BOEING_WDM_COIL_MECHANICAL_ANCHOR.x)
      const dashedSubpaths = template.symbol.pathSubpaths?.filter((s) => s.stroke?.dash === 'dashed') ?? []
      expect(dashedSubpaths).toHaveLength(1)
      const mechSubpath = dashedSubpaths[0]
      expect(mechSubpath.id).toBe(template.mechanicalLinkSubpathId)
      expect(mechSubpath.stroke?.dashLength).toBe(4)
      expect(mechSubpath.stroke?.dashGap).toBe(3)
      const expectedCoilAnchorY = 10 + template.contactGroupCount * 60 + BOEING_WDM_COIL_MECHANICAL_ANCHOR.y
      expect(mechSubpath.d).toBe(`M 36 32 V ${expectedCoilAnchorY}`)
      expect(template.ports.some((p) => p.x === template.mechanicalAxisX)).toBe(false)
      for (const p of template.ports) {
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.x).toBeLessThanOrEqual(template.symbol.width)
        expect(p.y).toBeGreaterThanOrEqual(0)
        expect(p.y).toBeLessThanOrEqual(template.symbol.height)
      }
    }

    expect(k2.lruBorder).toBe('complete')
    expect(r352.lruBorder).toBe('incomplete-z-left')
    expect(r276.lruBorder).toBe('complete')
    expect(sixGroups.lruBorder).toBe('incomplete-z-right')

    const r352X2 = r352.ports.find((p) => p.id === 'X2')!
    const r352X1 = r352.ports.find((p) => p.id === 'X1')!
    expect(r352X2.y).toBeLessThan(r352X1.y)

    const zeroComposite = createBoeingWdmCompositeRelayRepresentation({
      id: 'boeing.wdm.composite.zero',
      code: 'WDM-0',
      name: 'Relé WDM 0',
      contactGroupCount: 0,
    })
    expect(zeroComposite.contactGroupCount).toBe(1)
    expect(zeroComposite.ports).toHaveLength(5)

    const nanComposite = createBoeingWdmCompositeRelayRepresentation({
      id: 'boeing.wdm.composite.nan',
      code: 'WDM-NAN',
      name: 'Relé WDM NaN',
      contactGroupCount: Number.NaN,
    })
    expect(nanComposite.contactGroupCount).toBe(1)

    const leftSafe = createBoeingWdmCompositeRelayRepresentation({
      id: 'boeing.wdm.composite.left-safe',
      code: 'WDM-L',
      name: 'Relé WDM izquierda',
      contactGroupCount: 2,
      contactSide: 'left',
      lruBorder: 'incomplete-z-right',
    })
    expect(leftSafe.ports.slice(0, 6).every((p) => p.x === 0)).toBe(true)

    expect(() =>
      createBoeingWdmCompositeRelayRepresentation({
        id: 'boeing.wdm.composite.invalid',
        code: 'WDM-ERR',
        name: 'Relé inválido',
        contactGroupCount: 1,
        contactSide: 'left',
        lruBorder: 'incomplete-z-left',
      }),
    ).toThrow()

    expect(() =>
      assertValidCatalog({
        schemaVersion: 1,
        catalogId: 'boeing-wdm-composite-test',
        components: [k2.record, r352.record, r276.record, sixGroups.record],
      }),
    ).not.toThrow()
  })
})
