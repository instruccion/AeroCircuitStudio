import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { dia, shapes } from '@joint/core'
import {
  deriveNetworks,
  createBlankProject,
  isPortCompatible,
  parseProjectJson,
  reflectPortLayout,
  removeCellsAndIncidentWires,
  type ComponentInstance,
  type PortDefinition,
  type ProjectDocument,
  type SymbolDefinition,
  type SymbolLevel,
  type WireConnection,
} from './domain'
import { SnapshotHistory } from './history'
import ComponentStudio from './ComponentStudio'
import { assertValidCatalog, CATALOG_UPDATED_EVENT, DEFAULT_CATALOG, localComponentRepository } from './component-catalog/catalog'
import { DEFAULT_LIBRARY_REGISTRY, LIBRARY_REGISTRY_STORAGE_KEY, LIBRARY_REGISTRY_UPDATED_EVENT, localLibraryRepository } from './component-catalog/libraries'
import { AERONAUTICAL_RELAY_MODELS, BOEING_WDM_RELAY_MODELS } from './component-catalog/aeronautical-relays'
import type { LibraryCategory, LibraryRegistry } from './component-catalog/libraries'
import type { ComponentCatalog, ComponentPort } from './component-catalog/types'
import { catalogRecordToSymbols } from './component-catalog/cad-adapter'
import { connectionFromLink, createComponentAtAnchor, createComponentCell } from './cad-operations'
import { DEMO_PROJECT_CONFIG } from './defaultProject'
import { selectionAfterClick } from './selection'
import { InteractionRibbon } from './interaction/InteractionRibbon'
import { applyInteractionAction, createRuntimeComponentState } from './interaction/engine'
import { renderInteractionOverlay } from './interaction/visual'
import type { InteractionAction, InteractionEvent, RuntimeComponentState } from './interaction/contracts'
import { renderWireAnimation, type WireVisualState } from './connectivity/visual-animation'
import { applySeriesInsertion, isSimpleLineCandidate, planSeriesInsertion } from './connectivity/series-insertion'
import './App.css'

const GRID = 20

function snap(value: number): number {
  return Math.round(value / GRID) * GRID
}
function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

function readComponentInstances(graph: dia.Graph): ComponentInstance[] {
  return graph.getElements().flatMap((cell) => {
    const data = cell.get('componentData') as {
      definitionId?: unknown
      definitionRevisionId?: unknown
      definitionVersion?: unknown
      symbolLevel?: unknown
      symbolVariantId?: unknown
      mirrorX?: unknown
      mirrorY?: unknown
      tag?: unknown
      propertyOverrides?: unknown
      deviceInstanceId?: unknown
      symbolUseId?: unknown
      representationRole?: unknown
      representationId?: unknown
    } | undefined
    if (typeof data?.definitionId !== 'string') return []
    const position = cell.position()
    return [
      {
        id: String(cell.id),
        definitionId: data.definitionId,
        definitionRevisionId:
          typeof data.definitionRevisionId === 'string' ? data.definitionRevisionId : undefined,
        definitionVersion:
          typeof data.definitionVersion === 'string' ? data.definitionVersion : undefined,
        symbolLevel:
          data.symbolLevel === 1 || data.symbolLevel === 2 || data.symbolLevel === 3
            ? data.symbolLevel
            : undefined,
        symbolVariantId:
          typeof data.symbolVariantId === 'string' ? data.symbolVariantId : undefined,
        mirrorX: data.mirrorX === true,
        mirrorY: data.mirrorY === true,
        tag: typeof data.tag === 'string' ? data.tag : data.definitionId,
        x: position.x,
        y: position.y,
        rotation: cell.angle(),
        propertyOverrides: (data.propertyOverrides && typeof data.propertyOverrides === 'object'
          ? data.propertyOverrides
          : {}) as ComponentInstance['propertyOverrides'],
        deviceInstanceId:
          typeof data.deviceInstanceId === 'string' ? data.deviceInstanceId : undefined,
        symbolUseId:
          typeof data.symbolUseId === 'string' ? data.symbolUseId : undefined,
        representationRole:
          typeof data.representationRole === 'string' ? data.representationRole : undefined,
        representationId:
          typeof data.representationId === 'string' ? data.representationId : undefined,
      },
    ]
  })
}

function makeJunction(x: number, y: number) {
  const cell = new shapes.standard.Circle({
    id: newId('junction'),
    position: { x, y },
    size: { width: 14, height: 14 },
    attrs: {
      body: { fill: '#0f172a', stroke: '#0f172a', strokeWidth: 1 },
      label: { text: '' },
    },
    ports: {
      groups: {
        junction: {
          position: { name: 'right' },
          attrs: {
            portBody: {
              magnet: true,
              r: 6,
              fill: '#0f172a',
              stroke: '#ffffff',
              strokeWidth: 1.5,
            },
          },
          markup: [{ tagName: 'circle', selector: 'portBody' }],
        },
      },
      items: [{ id: 'junction', group: 'junction' }],
    },
  })
  cell.set('junctionData', { explicit: true, domain: 'electrical_power' })
  return cell
}

function loadLibraryState(): { registry: LibraryRegistry; error: string | null } {
  try {
    return { registry: localLibraryRepository.load(), error: null }
  } catch (error) {
    return { registry: structuredClone(DEFAULT_LIBRARY_REGISTRY), error: error instanceof Error ? error.message : 'No se pudo leer la biblioteca local.' }
  }
}

interface PendingSeriesInsertion {
  definition: SymbolDefinition
  instanceId: string
  wireId: string
  secondWireId: string
  position: { x: number; y: number }
  angle: number
  portPairs: Array<[string, string]>
  selectedPortPair: string
}

export default function App() {
  const [screen, setScreen] = useState<'editor' | 'components'>('editor')
  const [catalog, setCatalog] = useState<ComponentCatalog>(() => {
    try {
      return localComponentRepository.load()
    } catch {
      return structuredClone(DEFAULT_CATALOG)
    }
  })
  const [libraryState, setLibraryState] = useState(loadLibraryState)

  // Canvas & JointJS refs
  const canvasRef = useRef<HTMLDivElement>(null)
  const graphRef = useRef<dia.Graph | null>(null)
  const sheetGraphsRef = useRef<Record<string, dia.Graph.JSON>>({})
  const sheetConnectionsRef = useRef<Record<string, WireConnection[]>>({})
  const connectionsRef = useRef<WireConnection[]>([])
  const sheetComponentsRef = useRef<Record<string, ComponentInstance[]>>({})
  const componentsRef = useRef<ComponentInstance[]>([])
  const paperRef = useRef<dia.Paper | null>(null)
  const historyRef = useRef(new SnapshotHistory<string>())
  const sheetHistoriesRef = useRef<Record<string, SnapshotHistory<string>>>({})
  const activeSheetRef = useRef(DEMO_PROJECT_CONFIG.activeSheetId)
  const restoreRef = useRef(false)
  const suppressHistoryRef = useRef(false)
  const recordHistoryRef = useRef<() => void>(() => undefined)
  const snapRef = useRef(true)
  const translationRef = useRef({ x: 0, y: 0 })
  const fileInputRef = useRef<HTMLInputElement>(null)
  const librarySearchInputRef = useRef<HTMLInputElement>(null)
  const focusLibrarySearchAfterOpenRef = useRef(false)
  const clipboardRef = useRef<{ cells: dia.Cell.JSON[]; connections: WireConnection[] } | null>(null)
  const designLockedRef = useRef(false)
  const interactionModeRef = useRef(false)

  // Project state
  const [title, setTitle] = useState(DEMO_PROJECT_CONFIG.title)
  const [projectId, setProjectId] = useState<string>(DEMO_PROJECT_CONFIG.id)
  const [connections, setConnections] = useState<WireConnection[]>([])
  const [_componentInstances, setComponentInstances] = useState<ComponentInstance[]>([])
  const [sheets, setSheets] = useState(DEMO_PROJECT_CONFIG.sheets)
  const [activeSheet, setActiveSheet] = useState(DEMO_PROJECT_CONFIG.activeSheetId)

  // UI Panels and Navigation state
  const [activeRibbonTab, setActiveRibbonTab] = useState('Inicio')
  const [runtimeStates, setRuntimeStates] = useState<Record<string, RuntimeComponentState>>({})
  const [interactionEvents, setInteractionEvents] = useState<InteractionEvent[]>([])
  const [leftTab, setLeftTab] = useState<'Biblioteca' | 'Navegador' | 'Proyecto'>('Biblioteca')
  const [selectedLibraryId, setSelectedLibraryId] = useState<'all' | 'unclassified' | string>('all')
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null)
  const [expandedLibraryIds, setExpandedLibraryIds] = useState<Set<string>>(() => new Set(['library-electrical']))
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<Set<string>>(() => new Set())
  const [activeInspectorTab, setActiveInspectorTab] = useState<'Propiedades' | 'Información'>('Propiedades')
  const [bottomDockTab, setBottomDockTab] = useState<'mensajes' | 'validacion' | 'referencias'>('mensajes')

  useEffect(() => {
    if (leftTab === 'Biblioteca' && focusLibrarySearchAfterOpenRef.current) {
      focusLibrarySearchAfterOpenRef.current = false
      librarySearchInputRef.current?.focus()
    }
  }, [leftTab])

  // Search & Filtering
  const [query, setQuery] = useState('')
  const [projectSearchQuery, setProjectSearchQuery] = useState('')
  const [drawingLevel, setDrawingLevel] = useState<SymbolLevel>(3)

  // Editor tools & selection
  const [activeTool, setActiveTool] = useState<'select' | 'select-area' | 'symbol' | 'wire' | 'text'>('select')
  const [selected, setSelected] = useState<string[]>([])
  const [zoom, setZoomValue] = useState(1)
  const [showGrid, setShowGrid] = useState(true)
  const [snapEnabled, setSnapEnabled] = useState(true)
  const [showGuides, setShowGuides] = useState(false)
  const [status, setStatus] = useState('Listo')
  const [revision, setRevision] = useState(0)
  const [historyAvailability, setHistoryAvailability] = useState({ undo: false, redo: false })
  const [clipboardAvailable, setClipboardAvailable] = useState(false)
  const [renderGraph, setRenderGraph] = useState<dia.Graph | null>(null)
  const [wireAnimationEnabled, setWireAnimationEnabled] = useState(false)
  const [wireAnimationColor, setWireAnimationColor] = useState('#0284c7')
  const [wireAnimationSpeed, setWireAnimationSpeed] = useState(1.4)
  const [wireAnimationDirection, setWireAnimationDirection] = useState<'forward' | 'reverse'>('forward')
  const [wireVisualState, setWireVisualState] = useState<WireVisualState>('active')
  const [pendingSeriesInsertion, setPendingSeriesInsertion] = useState<PendingSeriesInsertion | null>(null)

  useEffect(() => {
    interactionModeRef.current = activeRibbonTab === 'Interacción'
    designLockedRef.current = ['Interacción', 'Simulación', 'Troubleshooting'].includes(activeRibbonTab)
    if (designLockedRef.current) setPendingSeriesInsertion(null)
  }, [activeRibbonTab])

  useEffect(() => {
    const paper = paperRef.current
    const graph = graphRef.current
    if (!paper || !graph) return
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const designView = !['Interacción', 'Simulación', 'Troubleshooting'].includes(activeRibbonTab)
    for (const link of graph.getLinks()) {
      const view = paper.findViewByModel(link) as dia.LinkView | undefined
      if (!view) continue
      if (wireAnimationEnabled && designView) renderWireAnimation(view, { color: wireAnimationColor, speedSeconds: wireAnimationSpeed, direction: wireAnimationDirection, state: wireVisualState, reducedMotion })
      else renderWireAnimation(view, { color: wireAnimationColor, speedSeconds: wireAnimationSpeed, direction: wireAnimationDirection, state: 'inactive', reducedMotion })
    }
  }, [revision, wireAnimationEnabled, wireAnimationColor, wireAnimationSpeed, wireAnimationDirection, wireVisualState, renderGraph, activeRibbonTab])

  // Load catalog updates
  useEffect(() => {
    const refresh = (event?: Event) => {
      const detail = event instanceof CustomEvent ? event.detail : null
      if (detail) {
        try {
          assertValidCatalog(detail)
          setCatalog(detail)
          return
        } catch {
          // Invalid catalog snapshots are ignored; the last valid local catalog remains active.
        }
      }
      try {
        const next = localComponentRepository.load()
        assertValidCatalog(next)
        setCatalog(next)
      } catch {
        setStatus('No se pudo leer el catálogo local')
      }
    }
    window.addEventListener(CATALOG_UPDATED_EVENT, refresh)
    return () => window.removeEventListener(CATALOG_UPDATED_EVENT, refresh)
  }, [])

  // La biblioteca CAD lee el mismo registro persistente que ComponentStudio.
  useEffect(() => {
    const refresh = () => {
      const next = loadLibraryState()
      setLibraryState(next)
      if (next.error) setStatus('No se pudo leer el registro de bibliotecas')
    }
    const refreshStorage = (event: StorageEvent) => {
      if (event.key === LIBRARY_REGISTRY_STORAGE_KEY) refresh()
    }
    window.addEventListener(LIBRARY_REGISTRY_UPDATED_EVENT, refresh)
    window.addEventListener('storage', refreshStorage)
    return () => {
      window.removeEventListener(LIBRARY_REGISTRY_UPDATED_EVENT, refresh)
      window.removeEventListener('storage', refreshStorage)
    }
  }, [])

  // Initialize JointJS Paper and Graph
  useEffect(() => {
    if (!canvasRef.current || typeof window === 'undefined' || !canvasRef.current.ownerDocument) return
    let paper: dia.Paper | null = null
    const paperHost = canvasRef.current
    const paperMount = paperHost.ownerDocument.createElement('div')
    paperMount.className = 'joint-paper-mount'
    paperHost.appendChild(paperMount)
    const graph = new dia.Graph({}, { cellNamespace: shapes })
    try {
      paper = new dia.Paper({
        // JointJS removes its own `el` during cleanup. Keep that node separate
        // from the React-owned host so StrictMode remounts do not detach the canvas.
        el: paperMount,
        model: graph,
        width: 2200,
        height: 1400,
        gridSize: GRID,
        drawGrid: { name: 'mesh', args: { color: '#e2e8f0', thickness: 1 } },
        background: { color: '#ffffff' },
        cellViewNamespace: shapes,
        async: true,
        sorting: dia.Paper.sorting.APPROX,
        defaultRouter: { name: 'manhattan', args: { step: GRID, padding: 12 } },
        defaultConnector: { name: 'normal' },
        linkPinning: false,
        validateConnection: (sourceView, sourceMagnet, targetView, targetMagnet) => {
          if (designLockedRef.current) return false
          if (!sourceMagnet || !targetMagnet || sourceView === targetView) return false
          const sourceId = sourceMagnet.getAttribute('port')
          const targetId = targetMagnet.getAttribute('port')
          if (!sourceId || !targetId) return false
          const sourceData = sourceView.model.get('componentData') as
            | { ports?: PortDefinition[] }
            | undefined
          const targetData = targetView.model.get('componentData') as
            | { ports?: PortDefinition[] }
            | undefined
          const sourceJunction = Boolean(sourceView.model.get('junctionData'))
          const targetJunction = Boolean(targetView.model.get('junctionData'))
          if (sourceJunction || targetJunction) return true
          const sourcePort = sourceData?.ports?.find((port) => port.id === sourceMagnet.getAttribute('port'))
          const targetPort = targetData?.ports?.find((port) => port.id === targetMagnet.getAttribute('port'))
          return Boolean(sourcePort && targetPort && isPortCompatible(sourcePort, targetPort))
        },
        interactive: (_cellView, _eventName) => !designLockedRef.current,
      })
    } catch {
      // In virtual test environments (jsdom) where SVG DOM methods aren't fully implemented
      paper = null
      paperMount.remove()
    }

    graphRef.current = graph
    setRenderGraph(graph)
    paperRef.current = paper

    // Inicializar el proyecto de demostración con hojas vacías para no mostrar datos no verificados.
    const initialGraphData = { cells: [] }
    restoreRef.current = true
    graph.fromJSON(initialGraphData as dia.Graph.JSON)
    restoreRef.current = false
    componentsRef.current = readComponentInstances(graph)
    setComponentInstances(componentsRef.current)
    for (const sheet of DEMO_PROJECT_CONFIG.sheets) {
      sheetGraphsRef.current[sheet.id] = { cells: [] } as dia.Graph.JSON
      sheetConnectionsRef.current[sheet.id] = []
      sheetComponentsRef.current[sheet.id] = []
      const history = new SnapshotHistory<string>()
      history.reset(JSON.stringify({ graph: sheetGraphsRef.current[sheet.id], connections: [], componentInstances: sheetComponentsRef.current[sheet.id] }))
      sheetHistoriesRef.current[sheet.id] = history
    }

    const recordHistory = () => {
      if (restoreRef.current || suppressHistoryRef.current) return
      componentsRef.current = readComponentInstances(graph)
      setComponentInstances(componentsRef.current)
      const snapshot = JSON.stringify({
        graph: graph.toJSON(),
        connections: connectionsRef.current,
        componentInstances: componentsRef.current,
      })
      if (historyRef.current.push(snapshot)) {
        sheetHistoriesRef.current[activeSheetRef.current] = historyRef.current
        setHistoryAvailability({
          undo: historyRef.current.canUndo,
          redo: historyRef.current.canRedo,
        })
        setRevision((value) => value + 1)
      }
    }
    recordHistoryRef.current = recordHistory

    historyRef.current = sheetHistoriesRef.current[DEMO_PROJECT_CONFIG.activeSheetId]

    graph.on('add remove change', recordHistory)

    if (paper) {
      paper.on('element:pointerclick', (view, evt) => {
        const id = String(view.model.id)
        setSelected((current) => selectionAfterClick(current, id, { toggle: evt.ctrlKey || evt.metaKey, additive: evt.shiftKey }))
      })

      paper.on('link:pointerclick', (view, evt) => {
        const id = String(view.model.id)
        setSelected((current) => selectionAfterClick(current, id, { toggle: evt.ctrlKey || evt.metaKey, additive: evt.shiftKey }))
      })

      paper.on('element:pointerup', (view) => {
        if (designLockedRef.current) return
        if (!snapRef.current) return
        const point = view.model.position()
        view.model.position(snap(point.x), snap(point.y))
      })

      paper.on('blank:pointerdown', () => setSelected([]))

      paper.on('link:connect', (linkView) => {
        const link = linkView.model as dia.Link
        if (designLockedRef.current) {
          link.remove()
          setStatus('Conexiones bloqueadas durante Interacción')
          return
        }
        const connection = connectionFromLink(graph, link)
        if (!connection) {
          link.remove()
          setStatus('Conexión rechazada: terminales incompatibles')
          return
        }
        connectionsRef.current = [
          ...connectionsRef.current.filter((item) => item.id !== connection.id),
          connection,
        ]
        setConnections(connectionsRef.current)
        link.set('wireData', { domain: connection.domain, route: 'orthogonal' })
        setStatus('Conexión asociada a terminales identificados')
      })
    }

    const resize = () => {
      if (paper && paperHost.isConnected) {
        paper.setDimensions(
          Math.max(paperHost.clientWidth || 2200, 1200),
          Math.max(paperHost.clientHeight || 1400, 800)
        )
      }
    }
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    if (observer && paperHost.isConnected) observer.observe(paperHost)

    // Pan behavior with middle click or space/shift
    const paperElement = paperHost
    let panStart: { x: number; y: number; tx: number; ty: number; pointerId: number } | null = null
    const onPointerDown = (event: PointerEvent) => {
      const blank =
        (event.target as Element | null)?.closest('.joint-paper-background') ||
        (event.target as Element | null)?.classList.contains('joint-paper')
      if ((!blank && event.button !== 1) || (event.button !== 1 && !event.shiftKey)) return
      panStart = {
        x: event.clientX,
        y: event.clientY,
        tx: translationRef.current.x,
        ty: translationRef.current.y,
        pointerId: event.pointerId,
      }
      paperElement.setPointerCapture(event.pointerId)
      event.preventDefault()
    }
    const onPointerMove = (event: PointerEvent) => {
      if (!panStart || !paper) return
      translationRef.current = {
        x: panStart.tx + event.clientX - panStart.x,
        y: panStart.ty + event.clientY - panStart.y,
      }
      paper.translate(translationRef.current.x, translationRef.current.y)
    }
    const onPointerUp = () => {
      panStart = null
    }

    if (paperElement) {
      paperElement.addEventListener('pointerdown', onPointerDown)
      paperElement.addEventListener('pointermove', onPointerMove)
      paperElement.addEventListener('pointerup', onPointerUp)
    }
    resize()

    return () => {
      if (observer) observer.disconnect()
      if (paperElement) {
        paperElement.removeEventListener('pointerdown', onPointerDown)
        paperElement.removeEventListener('pointermove', onPointerMove)
        paperElement.removeEventListener('pointerup', onPointerUp)
      }
      if (paper) paper.remove()
      else paperMount.remove()
      if (paperRef.current === paper) paperRef.current = null
      if (graphRef.current === graph) graphRef.current = null
      graph.off()
    }
  }, [])

  useEffect(() => {
    paperRef.current?.setGrid(showGrid ? { name: 'mesh', args: { color: '#e2e8f0', thickness: 1 } } : false)
  }, [showGrid])

  useEffect(() => {
    if (activeRibbonTab !== 'Interacción') return
    setRuntimeStates((current) => {
      let changed = false
      const next = { ...current }
      for (const cell of graphRef.current?.getElements() ?? []) {
        const id = String(cell.id)
        if (next[id]) continue
        const componentData = cell.get('componentData') as { definitionId?: string; behaviorModelRef?: string | null } | undefined
        const state = componentData?.definitionId ? createRuntimeComponentState(id, componentData.definitionId, componentData.behaviorModelRef) : null
        if (state) { next[id] = state; changed = true }
      }
      return changed ? next : current
    })
  }, [activeRibbonTab, activeSheet, revision])

  useEffect(() => {
    const paper = paperRef.current
    if (!paper || !renderGraph) return
    for (const cell of renderGraph.getElements()) {
      const view = paper.findViewByModel(cell)
      if (view) renderInteractionOverlay(view as dia.ElementView, activeRibbonTab === 'Interacción' ? runtimeStates[String(cell.id)] : undefined)
    }
  }, [activeRibbonTab, renderGraph, revision, runtimeStates])

  useEffect(() => {
    snapRef.current = snapEnabled
  }, [snapEnabled])

  useEffect(() => {
    const paper = paperRef.current
    if (!paper) return
    for (const cell of graphRef.current?.getCells() ?? []) {
      const view = paper.findViewByModel(cell)
      if (!view) continue
      view.el.classList.toggle('is-selected', selected.includes(String(cell.id)))
    }
  }, [selected, revision])

  // Sheet switching logic
  useEffect(() => {
    activeSheetRef.current = activeSheet
    const snapshot = sheetGraphsRef.current[activeSheet]
    const history = sheetHistoriesRef.current[activeSheet]
    if (history) historyRef.current = history
    setHistoryAvailability({ undo: historyRef.current.canUndo, redo: historyRef.current.canRedo })
    if (graphRef.current) {
      restoreRef.current = true
      graphRef.current.fromJSON(snapshot ?? { cells: [] })
      restoreRef.current = false
      connectionsRef.current = sheetConnectionsRef.current[activeSheet] ?? []
      setConnections(connectionsRef.current)
      componentsRef.current =
        sheetComponentsRef.current[activeSheet] ?? readComponentInstances(graphRef.current)
      setComponentInstances(componentsRef.current)
      if (!history) {
        historyRef.current = new SnapshotHistory<string>()
        historyRef.current.reset(JSON.stringify({ graph: snapshot ?? { cells: [] }, connections: connectionsRef.current, componentInstances: componentsRef.current }))
        sheetHistoriesRef.current[activeSheet] = historyRef.current
      }
      setSelected([])
      setRevision((value) => value + 1)
    }
  }, [activeSheet])

  const cells = renderGraph?.getCells() ?? []
  const isDesignLocked = ['Interacción', 'Simulación', 'Troubleshooting'].includes(activeRibbonTab)
  const _networks = deriveNetworks(connections)
  void _networks
  void historyAvailability
  const selectedCell = selected.length === 1 ? renderGraph?.getCell(selected[0]) : undefined
  const selectedData = selectedCell?.get('componentData') as
    | {
        name?: string
        tag?: string
        domain?: string
        properties?: Record<string, unknown>
        validationStatus?: string
        isLru?: boolean
        definitionId?: string
        symbolLevel?: 1 | 2 | 3
        definitionVersion?: string
        behaviorModelRef?: string | null
        ports?: PortDefinition[]
        category?: string
        ata?: string[]
      }
    | undefined
  const selectedRuntimeState = selectedCell ? runtimeStates[String(selectedCell.id)] : undefined

  // Convertir las revisiones de la biblioteca maestra a stencils CAD + relés aeronáuticos (Fase 2.1).
  const allRelayModels = [...AERONAUTICAL_RELAY_MODELS, ...BOEING_WDM_RELAY_MODELS]
  const catalogIds = new Set(catalog.components.map((record) => record.id))
  const relayRecords = allRelayModels.map((model) => model.record).filter((record) => !catalogIds.has(record.id))
  const catalogSymbols: SymbolDefinition[] = [...catalog.components, ...relayRecords].flatMap(catalogRecordToSymbols)

  // El panel CAD consume únicamente variantes de revisiones del catálogo maestro.
  const allSymbols = catalogSymbols

  const libraryRegistry = libraryState.registry
  const activeLibraries = libraryRegistry.libraries.filter((library) => library.status === 'active').sort((a, b) => a.order - b.order)
  const knownMasterIds = new Set([...catalog.components, ...relayRecords].map((record) => record.id))
  const relaysCategory = libraryRegistry.categories.find((category) => category.libraryId === 'library-electrical' && category.name === 'Relés')
  const relayMemberships = relaysCategory
    ? allRelayModels
      .filter((model) => !libraryRegistry.memberships.some((m) => m.symbolDefinitionId === model.id && m.categoryId === relaysCategory.id))
      .map((model) => ({ libraryId: 'library-electrical', categoryId: relaysCategory.id, symbolDefinitionId: model.id }))
    : []
  const memberships = [...libraryRegistry.memberships, ...relayMemberships].filter((membership) => knownMasterIds.has(membership.symbolDefinitionId))
  const membershipsByCategory = (categoryId: string) => memberships.filter((membership) => membership.categoryId === categoryId)
  const membershipsByLibrary = (libraryId: string) => memberships.filter((membership) => membership.libraryId === libraryId)
  const uniqueSymbolCount = (items: typeof memberships) => new Set(items.map((item) => item.symbolDefinitionId)).size
  const unclassifiedMasterIds = new Set([...knownMasterIds].filter((id) => !memberships.some((membership) => membership.symbolDefinitionId === id)))
  const countInLibrary = (libraryId: string) => uniqueSymbolCount(membershipsByLibrary(libraryId))
  const countInCategory = (categoryId: string) => uniqueSymbolCount(membershipsByCategory(categoryId))
  const selectedCategory = selectedCategoryId ? libraryRegistry.categories.find((item) => item.id === selectedCategoryId) : undefined
  const selectedLibrary = selectedLibraryId === 'all' || selectedLibraryId === 'unclassified'
    ? undefined
    : libraryRegistry.libraries.find((item) => item.id === selectedLibraryId)
  const selectedCategoryPath = selectedCategory ? (() => {
    const parts: string[] = []
    let current: LibraryCategory | undefined = selectedCategory
    while (current) {
      parts.unshift(current.name)
      current = current.parentId ? libraryRegistry.categories.find((item) => item.id === current!.parentId) : undefined
    }
    return [selectedLibrary?.name, ...parts].filter(Boolean).join(' / ')
  })() : null
  const queryText = query.trim().toLocaleLowerCase('es')
  const selectedMemberships = queryText || selectedLibraryId === 'all'
    ? memberships
    : selectedCategoryId
      ? membershipsByCategory(selectedCategoryId)
      : selectedLibraryId === 'unclassified'
        ? []
        : membershipsByLibrary(selectedLibraryId)
  const selectedMasterIds = new Set(selectedMemberships.map((membership) => membership.symbolDefinitionId))
  const libraryFilteredSymbols = queryText || selectedLibraryId === 'all'
    ? allSymbols
    : selectedLibraryId === 'unclassified'
      ? allSymbols.filter((symbol) => unclassifiedMasterIds.has(symbol.catalogComponentId ?? symbol.id))
      : allSymbols.filter((symbol) => selectedMasterIds.has(symbol.catalogComponentId ?? symbol.id))
  const filtered = libraryFilteredSymbols.filter((symbol) => !queryText || `${symbol.name} ${symbol.catalogComponentId ?? ''} ${symbol.id} ${symbol.category} ${symbol.subcategory} ${symbol.domain} ${symbol.level ?? ''}`.toLocaleLowerCase('es').includes(queryText))
  const librarySelectionLabel = queryText
    ? `Búsqueda global: ${query.trim()}`
    : selectedCategoryPath ?? selectedLibrary?.name ?? (selectedLibraryId === 'unclassified' ? 'Sin clasificar' : 'Todos los símbolos')

  function insertCompositeRepresentation(
    model: (typeof AERONAUTICAL_RELAY_MODELS)[number],
    representationId: string,
    deviceInstanceId: string,
    tag: string,
    x?: number,
    y?: number,
  ) {
    if (designLockedRef.current) { setStatus('La inserción está bloqueada durante Interacción'); return }
    const rep = model.representations.find((item) => item.id === representationId)
    const graph = graphRef.current
    const paper = paperRef.current
    if (!rep || !graph || (paper && !paper.el.isConnected)) {
      setStatus('No se pudo insertar la representación: el lienzo no está disponible')
      return
    }
    const anchor = { x: x ?? 360, y: y ?? 220 }
    const def: SymbolDefinition = {
      id: model.id,
      name: `${model.name} · ${rep.label}`,
      category: 'Eléctrica',
      subcategory: 'Relés',
      domain: 'electrical_power',
      ports: rep.ports.map((p) => ({
        id: p.id,
        label: p.label,
        domain: p.domain,
        interfaceId: p.interfaceId,
        direction: 'inout' as const,
        side: p.x <= 10 ? ('left' as const) : ('right' as const),
        offset: p.y / rep.symbol.height,
        position: { x: p.x, y: p.y },
        rules: { acceptsDomains: [p.domain] },
      })),
      svgPath: rep.symbol.path,
      properties: {},
      behaviorModelRef: null,
      validationStatus: 'unvalidated',
      level: 3,
      catalogComponentId: model.id,
    }
    const cell = createComponentAtAnchor(def, anchor, { width: paper?.el.clientWidth || 2200, height: paper?.el.clientHeight || 1400 }, tag)
    const existingData = (cell.get('componentData') ?? {}) as Record<string, unknown>
    const symbolUseId = `${deviceInstanceId}-${rep.id}-${crypto.randomUUID().slice(0, 6)}`
    cell.set('componentData', {
      ...existingData,
      deviceInstanceId,
      symbolUseId,
      representationRole: rep.role,
      representationId: rep.id,
    })
    if (selectedCell) {
      const selData = (selectedCell.get('componentData') ?? {}) as Record<string, unknown>
      if (!selData.deviceInstanceId && selData.definitionId === model.id && (!selData.representationRole || selData.representationRole === 'coil')) {
        selectedCell.set('componentData', {
          ...selData,
          deviceInstanceId,
          symbolUseId: `${deviceInstanceId}-coil-${crypto.randomUUID().slice(0, 6)}`,
          representationRole: 'coil',
          representationId: 'coil',
        })
      }
    }
    graph.addCell(cell)
    setSelected([String(cell.id)])
    setStatus(`${rep.label} (${tag}) insertado en lienzo`)
  }

  function addDefinition(definition: SymbolDefinition, x?: number, y?: number) {
    if (designLockedRef.current) { setStatus('La inserción está bloqueada durante Interacción'); return }
    const paper = paperRef.current
    const graph = graphRef.current
    const isTestEnvironment = import.meta.env.MODE === 'test'
    if (!graph || (!paper && !isTestEnvironment) || (paper && !paper.el.isConnected)) {
      setStatus('No se pudo insertar el símbolo: el lienzo no está disponible')
      return
    }
    const viewport = paper ? canvasRef.current?.parentElement?.getBoundingClientRect() : undefined
    const center = viewport && paper
      ? paper.clientToLocalPoint({ x: viewport.left + viewport.width / 2, y: viewport.top + viewport.height / 2 })
      : null
    const raw = { x: x ?? center?.x ?? 400, y: y ?? center?.y ?? 250 }
    const anchor = snapEnabled ? { x: snap(raw.x), y: snap(raw.y) } : raw
    const baseId = definition.catalogComponentId ?? definition.id
    const tag = `${baseId.toUpperCase().replaceAll(/[^A-Z0-9]/g, '')}-${
      graph.getElements().filter((cell) => Boolean(cell.get('componentData'))).length + 1
    }`
    try {
      const cell = createComponentAtAnchor(definition, anchor, { width: paper?.el.clientWidth || 2200, height: paper?.el.clientHeight || 1400 }, tag)
      graph.addCell(cell)
      if (graph.getCell(cell.id) !== cell) throw new Error('La instancia no quedó registrada en el grafo')
      setSelected([String(cell.id)])
    } catch (error) {
      setStatus(`No se pudo insertar el símbolo: ${error instanceof Error ? error.message : 'error del grafo'}`)
      return
    }
    setStatus(`${definition.name} insertado en lienzo`)
  }

  function addJunction() {
    if (designLockedRef.current) { setStatus('La edición de topología está bloqueada durante Interacción'); return }
    const graphNow = graphRef.current
    if (!graphNow) return
    const position = { x: 450, y: 250 }
    graphNow.addCell(makeJunction(position.x, position.y))
    setStatus('Unión explícita añadida; conecte los conductores a su terminal')
  }

  const rotateSelected = useCallback(() => {
    if (designLockedRef.current) { setStatus('La rotación está bloqueada durante Interacción'); return }
    for (const id of selected) {
      const cell = graphRef.current?.getCell(id)
      if (cell?.isElement()) cell.rotate(((Number(cell.get('angle')) || 0) + 90) % 360, true)
    }
    setStatus('Orientación girada 90°')
  }, [selected])

  function reflectSelected(axis: 'x' | 'y') {
    if (designLockedRef.current) { setStatus('La reflexión está bloqueada durante Interacción'); return }
    for (const id of selected) {
      const cell = graphRef.current?.getCell(id)
      if (!cell?.isElement() || !cell.get('componentData')) continue
      const data = cell.get('componentData') as Record<string, unknown>
      const mirrorX = axis === 'x' ? data.mirrorX !== true : data.mirrorX === true
      const mirrorY = axis === 'y' ? data.mirrorY !== true : data.mirrorY === true
      const size = cell.size()
      const ports = (data.ports as PortDefinition[] | undefined) ?? []
      const items = cell.get('ports/items') as Array<Record<string, unknown>>
      const baseLayout = items.map((item, index) => {
        const port = ports.find((entry) => entry.id === item.id)
        const baseX = port?.x ?? (index === 0 ? 0 : index === 1 ? size.width : size.width / 2)
        const baseY = port?.y ?? size.height / 2
        return {
          id: String(item.id),
          label: port?.label ?? '',
          domain: port?.domain ?? 'electrical_power',
          direction: port?.direction ?? 'inout',
          x: baseX,
          y: baseY,
        }
      })
      const layout = reflectPortLayout(baseLayout, size.width, size.height, mirrorX, mirrorY)
      cell.set(
        'ports/items',
        items.map((item) => {
          const port = layout.find((entry) => entry.id === item.id)
          return {
            ...item,
            args: { ...(item.args as Record<string, unknown> | undefined), x: port?.x, y: port?.y },
          }
        })
      )
      const translateX = mirrorX ? size.width : 0
      const translateY = mirrorY ? size.height : 0
      cell.attr(
        'body/transform',
        `translate(${translateX} ${translateY}) scale(${mirrorX ? -1 : 1} ${mirrorY ? -1 : 1})`
      )
      cell.set('componentData', { ...data, mirrorX, mirrorY })
    }
    setStatus(
      `Reflexión ${axis === 'x' ? 'horizontal' : 'vertical'} aplicada; terminales identificados conservados`
    )
  }

  const removeSelected = useCallback(() => {
    if (designLockedRef.current) { setStatus('La eliminación está bloqueada durante Interacción'); return }
    const graphNow = graphRef.current
    if (graphNow) {
      const wireIds = new Set(
        selected.flatMap((id) => {
          const cell = graphNow.getCell(id)
          return cell?.isElement() ? graphNow.getConnectedLinks(cell).map((link) => String(link.id)) : [id]
        })
      )
      connectionsRef.current = connectionsRef.current.filter((connection) => !wireIds.has(connection.id))
      sheetConnectionsRef.current[activeSheet] = connectionsRef.current
      setConnections(connectionsRef.current)
      removeCellsAndIncidentWires(graphNow, selected)
    }
    setSelected([])
    setStatus('Selección eliminada')
  }, [activeSheet, selected])

  const historyStep = useCallback(
    (direction: -1 | 1) => {
      if (designLockedRef.current) { setStatus('El historial de diseño está bloqueado durante Interacción'); return }
      const snapshot = direction < 0 ? historyRef.current.undo() : historyRef.current.redo()
      if (!snapshot) return
      const state = JSON.parse(snapshot) as {
        graph: dia.Graph.JSON
        connections: WireConnection[]
        componentInstances: ComponentInstance[]
      }
      restoreRef.current = true
      graphRef.current?.fromJSON(state.graph)
      restoreRef.current = false
      connectionsRef.current = state.connections
      componentsRef.current = state.componentInstances
      sheetConnectionsRef.current[activeSheet] = state.connections
      sheetComponentsRef.current[activeSheet] = state.componentInstances
      setConnections(state.connections)
      setComponentInstances(state.componentInstances)
      setRevision((value) => value + 1)
      setSelected([])
      setStatus(direction < 0 ? 'Deshacer' : 'Rehacer')
      setHistoryAvailability({
        undo: historyRef.current.canUndo,
        redo: historyRef.current.canRedo,
      })
    },
    [activeSheet]
  )

  function createNewProject() {
    if (designLockedRef.current) { setStatus('Cambie a Diseño para editar el proyecto'); return }
    const blank = createBlankProject()
    const sheet = blank.sheets[0]
    if (!sheet || !graphRef.current) return
    restoreRef.current = true
    graphRef.current.clear()
    restoreRef.current = false
    const graph = graphRef.current.toJSON()
    sheetGraphsRef.current = { [sheet.id]: graph }
    sheetConnectionsRef.current = { [sheet.id]: [] }
    sheetComponentsRef.current = { [sheet.id]: [] }
    connectionsRef.current = []
    componentsRef.current = []
    historyRef.current = new SnapshotHistory<string>()
    historyRef.current.reset(JSON.stringify({ graph, connections: [], componentInstances: [] }))
    sheetHistoriesRef.current = { [sheet.id]: historyRef.current }
    activeSheetRef.current = sheet.id
    setProjectId(blank.id)
    setTitle(blank.title)
    setSheets([{ id: sheet.id, name: sheet.name, level: blank.drawingLevel ?? 3, levelName: `Nivel ${blank.drawingLevel ?? 3}` }])
    setDrawingLevel(blank.drawingLevel ?? 3)
    setActiveSheet(sheet.id)
    setConnections([])
    setComponentInstances([])
    setSelected([])
    setHistoryAvailability({ undo: false, redo: false })
    setStatus('Proyecto nuevo vacío creado')
  }

  function saveProject(saveAs = false) {
    if (designLockedRef.current) { setStatus('Cambie a Diseño para guardar el esquema'); return }
    if (!graphRef.current) return
    const requestedName = saveAs ? window.prompt('Nombre del archivo del proyecto', title) : title
    if (requestedName === null) return
    const fileTitle = requestedName.trim() || 'aerocircuit'
    const sheetGraphs = { ...sheetGraphsRef.current, [activeSheet]: graphRef.current.toJSON() }
    const sheetConnections = { ...sheetConnectionsRef.current, [activeSheet]: connectionsRef.current }
    const sheetComponents = { ...sheetComponentsRef.current, [activeSheet]: componentsRef.current }
    const project: ProjectDocument = {
      schemaVersion: 1,
      drawingLevel,
      id: projectId,
      title,
      sheets: sheets.map((sheet) => ({ id: sheet.id, name: sheet.name, drawingLevel: sheet.level, pageSize: { width: 1600, height: 1000 } })),
      activeSheetId: activeSheet,
      graph: graphRef.current.toJSON(),
      sheetGraphs,
      componentInstances: componentsRef.current,
      sheetComponentInstances: sheetComponents,
      connections: connectionsRef.current,
      sheetConnections,
      technicalReferences: [],
    }
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' })
    )
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${
      fileTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'aerocircuit'
    }.aerocircuit.json`
    anchor.click()
    URL.revokeObjectURL(url)
    setStatus('Proyecto JSON guardado con éxito')
  }

  function exportSvg() {
    if (designLockedRef.current) { setStatus('Cambie a Diseño para exportar el esquema'); return }
    const svg = canvasRef.current?.querySelector('svg')
    if (!svg) { setStatus('No hay lienzo SVG disponible para exportar'); return }
    const copy = svg.cloneNode(true) as SVGSVGElement
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    copy.setAttribute('width', svg.getAttribute('width') ?? '2200')
    copy.setAttribute('height', svg.getAttribute('height') ?? '1400')
    const blob = new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'aerocircuit'}-${activeSheet}.svg`
    anchor.click()
    URL.revokeObjectURL(url)
    setStatus('SVG del lienzo actual exportado')
  }

  function exportPdf() {
    if (designLockedRef.current) { setStatus('Cambie a Diseño para imprimir el esquema'); return }
    setStatus('Se abrirá la impresión del navegador; seleccione Guardar como PDF.')
    window.print()
  }

  async function openProject(file?: File) {
    if (designLockedRef.current) { setStatus('Cambie a Diseño para abrir un proyecto'); return }
    if (!file) return
    try {
      const project = parseProjectJson(await file.text())
      restoreRef.current = true
      try {
        graphRef.current?.fromJSON(project.graph as dia.Graph.JSON)
      } finally {
        restoreRef.current = false
      }
      sheetGraphsRef.current = project.sheetGraphs ?? { [project.activeSheetId]: project.graph }
      sheetConnectionsRef.current = project.sheetConnections ?? { [project.activeSheetId]: project.connections }
      sheetComponentsRef.current = project.sheetComponentInstances ?? { [project.activeSheetId]: project.componentInstances }
      connectionsRef.current = sheetConnectionsRef.current[project.activeSheetId] ?? project.connections
      componentsRef.current =
        sheetComponentsRef.current[project.activeSheetId] ?? project.componentInstances
      setConnections(connectionsRef.current)
      setComponentInstances(componentsRef.current)
      sheetHistoriesRef.current = {}
      for (const [sheetId, snapshot] of Object.entries(sheetGraphsRef.current)) {
        const history = new SnapshotHistory<string>()
        history.reset(
          JSON.stringify({
            graph: snapshot,
            connections: sheetConnectionsRef.current[sheetId] ?? [],
            componentInstances: sheetComponentsRef.current[sheetId] ?? [],
          })
        )
        sheetHistoriesRef.current[sheetId] = history
      }
      sheetHistoriesRef.current = Object.fromEntries(project.sheets.map((sheet) => {
        if (sheetHistoriesRef.current[sheet.id]) return [sheet.id, sheetHistoriesRef.current[sheet.id]!]
        const history = new SnapshotHistory<string>()
        history.reset(JSON.stringify({ graph: { cells: [] }, connections: [], componentInstances: [] }))
        return [sheet.id, history]
      }))
      historyRef.current = sheetHistoriesRef.current[project.activeSheetId] ?? new SnapshotHistory<string>()
      if (!sheetHistoriesRef.current[project.activeSheetId])
        historyRef.current.reset(
          JSON.stringify({
            graph: project.graph,
            connections: project.connections,
            componentInstances: project.componentInstances,
          })
        )
      setHistoryAvailability({
        undo: historyRef.current.canUndo,
        redo: historyRef.current.canRedo,
      })
      setProjectId(project.id)
      setDrawingLevel(project.drawingLevel ?? 3)
      setTitle(project.title)
      setSheets(project.sheets.map((sheet) => {
        const level = sheet.drawingLevel ?? project.drawingLevel ?? 3
        return { id: sheet.id, name: sheet.name, level: level as 1 | 2 | 3, levelName: `Nivel ${level}` }
      }))
      setActiveSheet(project.activeSheetId)
      setSelected([])
      setStatus('Proyecto abierto desde JSON')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'No se pudo abrir el proyecto')
    }
  }

  function addSheet() {
    if (designLockedRef.current) { setStatus('La edición de hojas está bloqueada durante Interacción'); return }
    const usedNumbers = sheets.map((sheet) => Number(/Hoja\s+(\d+)/.exec(sheet.name)?.[1] ?? 0))
    const nextIdx = Math.max(0, ...usedNumbers) + 1
    const newSheet = {
      id: newId('sheet'),
      name: `Hoja ${nextIdx} – Nuevo esquema (Nivel 3)`,
      level: 3 as const,
      levelName: 'Nivel 3 – Esquema del sistema',
    }
    if (graphRef.current) sheetGraphsRef.current[activeSheet] = graphRef.current.toJSON()
    sheetConnectionsRef.current[activeSheet] = connectionsRef.current
    sheetComponentsRef.current[activeSheet] = componentsRef.current
    sheetGraphsRef.current[newSheet.id] = { cells: [] } as dia.Graph.JSON
    sheetConnectionsRef.current[newSheet.id] = []
    sheetComponentsRef.current[newSheet.id] = []
    const newHistory = new SnapshotHistory<string>()
    newHistory.reset(JSON.stringify({ graph: { cells: [] }, connections: [], componentInstances: [] }))
    sheetHistoriesRef.current[newSheet.id] = newHistory
    setHistoryAvailability({ undo: false, redo: false })
    restoreRef.current = true
    graphRef.current?.fromJSON({ cells: [] })
    restoreRef.current = false
    connectionsRef.current = []
    setConnections([])
    componentsRef.current = []
    setComponentInstances([])
    setSheets((current) => [...current, newSheet])
    setActiveSheet(newSheet.id)
    setStatus(`${newSheet.name} creada`)
  }

  function switchSheet(sheetId: string) {
    if (sheetId === activeSheet) return
    if (graphRef.current) sheetGraphsRef.current[activeSheet] = graphRef.current.toJSON()
    sheetConnectionsRef.current[activeSheet] = connectionsRef.current
    sheetComponentsRef.current[activeSheet] = componentsRef.current
    sheetHistoriesRef.current[activeSheet] = historyRef.current
    activeSheetRef.current = sheetId
    setActiveSheet(sheetId)
    const targetSheet = sheets.find((s) => s.id === sheetId)
    if (targetSheet) {
      setDrawingLevel(targetSheet.level)
    }
  }

  function removeSheet(sheetId: string) {
    if (designLockedRef.current) { setStatus('La edición de hojas está bloqueada durante Interacción'); return }
    if (sheets.length <= 1) { setStatus('El proyecto debe conservar al menos una hoja'); return }
    const remaining = sheets.filter((sheet) => sheet.id !== sheetId)
    const next = remaining[0]
    delete sheetGraphsRef.current[sheetId]
    delete sheetConnectionsRef.current[sheetId]
    delete sheetComponentsRef.current[sheetId]
    delete sheetHistoriesRef.current[sheetId]
    setSheets(remaining)
    if (activeSheet === sheetId && next) {
      restoreRef.current = true
      graphRef.current?.fromJSON(sheetGraphsRef.current[next.id] ?? { cells: [] })
      restoreRef.current = false
      connectionsRef.current = sheetConnectionsRef.current[next.id] ?? []
      componentsRef.current = sheetComponentsRef.current[next.id] ?? []
      setConnections(connectionsRef.current)
      setComponentInstances(componentsRef.current)
      activeSheetRef.current = next.id
      setActiveSheet(next.id)
      const history = sheetHistoriesRef.current[next.id]
      if (history) historyRef.current = history
      setSelected([])
      setRevision((value) => value + 1)
    }
    setStatus('Hoja eliminada')
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (designLockedRef.current) { setStatus('La inserción está bloqueada durante Interacción'); return }
    const id = event.dataTransfer.getData('application/aerocircuit-symbol')
    const definition = allSymbols.find((item) => item.id === id)
    if (!definition || !paperRef.current) return
    const point = paperRef.current.clientToLocalPoint({ x: event.clientX, y: event.clientY })
    const linkViews = paperRef.current.findLinkViewsAtPoint(point, { buffer: 10 })
    if (linkViews.length) {
      if (linkViews.length !== 1) { setStatus('Inserción en línea cancelada: hay varios conductores en el punto de colocación'); return }
      const linkView = linkViews[0]!
      const link = linkView.model
      const semanticWire = connectionsRef.current.find((wire) => wire.id === String(link.id))
      const path = linkView.getConnection()
      const commands = path.serialize().match(/[a-zA-Z]/g) ?? []
      const vertices = link.get('vertices') as unknown[] | undefined
      const nearest = path.closestPoint(point)
      const distance = nearest ? Math.hypot(nearest.x - point.x, nearest.y - point.y) : Infinity
      if (!semanticWire || !isSimpleLineCandidate(commands, vertices?.length ?? 0, distance, 12 / zoom)) {
        setStatus('Inserción en línea rechazada: seleccione el centro de un conductor recto simple sin vértices')
        return
      }
      const snapshot = definition.definitionSnapshot as { ports?: ComponentPort[]; defaultInlinePorts?: { firstPortId: string; secondPortId: string } } | undefined
      const ports = snapshot?.ports ?? []
      const instanceId = newId('component')
      const secondWireId = newId('wire')
      const preview = planSeriesInsertion({ wire: semanticWire, allWires: connectionsRef.current, componentId: instanceId, ports, selectedPortIds: snapshot?.defaultInlinePorts ? [snapshot.defaultInlinePorts.firstPortId, snapshot.defaultInlinePorts.secondPortId] : undefined, secondWireId, segmentIsSimple: true })
      if (preview.status === 'rejected') { setStatus(`Inserción en línea rechazada: ${preview.explanation}`); return }
      const portPairs: Array<[string, string]> = preview.status === 'ready' ? [preview.selectedPorts.map((port) => port.id) as [string, string]] : preview.candidates.map(([first, second]) => [first.id, second.id] as [string, string])
      const start = path.start ?? path.pointAtLength(0)
      const end = path.end ?? path.pointAtLength(path.length())
      if (!start || !end) { setStatus('No se pudo leer la geometría del cable'); return }
      if (Math.abs(start.x - end.x) > 1 && Math.abs(start.y - end.y) > 1) { setStatus('Inserción en línea rechazada: el segmento no es ortogonal'); return }
      const angle = Math.abs(end.x - start.x) < Math.abs(end.y - start.y) ? 90 : 0
      const nearestPoint = { x: nearest!.x, y: nearest!.y }
      setPendingSeriesInsertion({ definition, instanceId, wireId: semanticWire.id, secondWireId, position: nearestPoint, angle, portPairs, selectedPortPair: portPairs.length === 1 ? portPairs[0]!.join('|') : '' })
      setStatus(preview.status === 'ambiguous' ? 'Seleccione los terminales que se insertarán en serie' : 'Vista previa de inserción en serie lista')
      return
    }
    addDefinition(definition, point.x, point.y)
  }

  function confirmSeriesInsertion() {
    const pending = pendingSeriesInsertion
    const graph = graphRef.current
    if (!pending || !graph) return
    const semanticWire = connectionsRef.current.find((wire) => wire.id === pending.wireId)
    const pair = pending.selectedPortPair.split('|')
    if (!semanticWire || pair.length !== 2 || !pair[0] || !pair[1]) { setStatus('Seleccione un par de terminales compatibles'); return }
    const ports = (pending.definition.definitionSnapshot as { ports?: ComponentPort[] } | undefined)?.ports ?? []
    const plan = planSeriesInsertion({ wire: semanticWire, allWires: connectionsRef.current, componentId: pending.instanceId, ports, selectedPortIds: [pair[0], pair[1]], secondWireId: pending.secondWireId, segmentIsSimple: true })
    if (plan.status !== 'ready') { setStatus(plan.status === 'ambiguous' ? 'La selección sigue siendo ambigua' : `Inserción cancelada: ${plan.explanation}`); return }
    const baseId = pending.definition.catalogComponentId ?? pending.definition.id
    const tag = `${baseId.toUpperCase().replaceAll(/[^A-Z0-9]/g, '')}-${graph.getElements().filter((cell) => Boolean(cell.get('componentData'))).length + 1}`
    const size = { width: pending.definition.width ?? 90, height: pending.definition.height ?? 80 }
    const cell = createComponentCell(pending.definition, pending.position.x - size.width / 2, pending.position.y - size.height / 2, tag, pending.instanceId)
    if (pending.angle) cell.rotate(pending.angle, true)
    suppressHistoryRef.current = true
    try {
      applySeriesInsertion(graph, pending.wireId, cell, plan)
      connectionsRef.current = connectionsRef.current.filter((wire) => wire.id !== pending.wireId).concat(plan.wires)
      sheetConnectionsRef.current[activeSheet] = connectionsRef.current
      setConnections(connectionsRef.current)
      suppressHistoryRef.current = false
      recordHistoryRef.current()
      setSelected([pending.instanceId])
      setPendingSeriesInsertion(null)
      setStatus(`${pending.definition.name} insertado en serie; se conservaron los extremos semánticos`)
    } catch (error) {
      suppressHistoryRef.current = false
      setStatus(`No se pudo completar la inserción: ${error instanceof Error ? error.message : 'error del grafo'}`)
    }
  }

  function updateSelectedProperty(key: string, value: string) {
    if (designLockedRef.current) return
    if (!selectedCell || !selectedData) return
    const data = selectedCell.get('componentData') as Record<string, unknown>
    const properties = { ...(data.properties as Record<string, unknown> | undefined), [key]: value || null }
    const propertyOverrides = { ...(data.propertyOverrides as Record<string, unknown> | undefined), [key]: value || null }
    selectedCell.set('componentData', { ...data, properties, propertyOverrides, validationStatus: 'unvalidated' })
  }

  function updateSelectedTag(value: string) {
    if (designLockedRef.current) return
    if (!selectedCell || !selectedData) return
    const data = selectedCell.get('componentData') as Record<string, unknown>
    selectedCell.set('componentData', { ...data, tag: value })
    selectedCell.attr('label/text', value)
  }

  function dispatchInteraction(command: InteractionAction['command']) {
    if (!interactionModeRef.current || !selectedCell || !selectedData?.definitionId) return
    const instanceId = String(selectedCell.id)
    const current = runtimeStates[instanceId] ?? createRuntimeComponentState(instanceId, selectedData.definitionId, selectedData.behaviorModelRef)
    if (!current) { setStatus('Este componente no tiene una interacción demostrativa configurada'); return }
    const action: InteractionAction = { id: crypto.randomUUID(), targetInstanceId: instanceId, command, requestedAt: new Date().toISOString() }
    const result = applyInteractionAction(current, action)
    setRuntimeStates((states) => ({ ...states, [instanceId]: result.state }))
    setInteractionEvents((events) => [...events.slice(-99), result.event])
    setStatus(result.event.diagnostic ?? `Comando ${command}: ${result.event.resultingState} (demostración discreta)`)
  }

  function resetInteraction() {
    dispatchInteraction('reset')
  }

  function copySelected() {
    const graph = graphRef.current
    if (!graph) return
    const elements = selected.map((id) => graph.getCell(id)).filter((cell): cell is dia.Element => Boolean(cell?.isElement()))
    if (!elements.length) { setStatus('Seleccione elementos para copiar'); return }
    const ids = new Set(elements.map((cell) => String(cell.id)))
    const links = [...new Set(elements.flatMap((cell) => graph.getConnectedLinks(cell)))].filter((link) => {
      const source = link.get('source') as { id?: unknown }
      const target = link.get('target') as { id?: unknown }
      return typeof source.id === 'string' && typeof target.id === 'string' && ids.has(source.id) && ids.has(target.id)
    })
    clipboardRef.current = {
      cells: [...elements, ...links].map((cell) => cell.toJSON()),
      connections: connectionsRef.current.filter((wire) => ids.has(wire.source.elementId) && ids.has(wire.target.elementId)),
    }
    setClipboardAvailable(true)
    setStatus(`${elements.length} elemento(s) copiado(s); solo se incluyen cables internos de la selección`)
  }

  function pasteSelected() {
    const graph = graphRef.current
    const clipboard = clipboardRef.current
    if (!graph || !clipboard?.cells.length) { setStatus('No hay elementos copiados'); return }
    const staging = new dia.Graph({}, { cellNamespace: shapes })
    staging.fromJSON({ cells: clipboard.cells } as dia.Graph.JSON)
    const sourceCells = staging.getCells()
    const remap = new Map(sourceCells.map((cell) => [String(cell.id), newId(cell.isLink() ? 'wire' : 'component')]))
    const pasted = sourceCells.map((cell) => {
      const clone = cell.clone()
      const oldId = String(cell.id)
      clone.set('id', remap.get(oldId))
      if (clone.isElement()) {
        const position = clone.position()
        clone.position(position.x + 40, position.y + 40)
        const data = clone.get('componentData') as Record<string, unknown> | undefined
        if (data) clone.set('componentData', { ...data, tag: `${String(data.tag ?? 'COMP')}-COPIA` })
      } else if (clone.isLink()) {
        for (const end of ['source', 'target'] as const) {
          const endpoint = clone.get(end) as { id?: unknown }
          if (typeof endpoint.id === 'string' && remap.has(endpoint.id)) clone.set(end, { ...endpoint, id: remap.get(endpoint.id) })
        }
      }
      return clone
    })
    const copiedWires = clipboard.connections.map((wire) => ({
      ...wire,
      id: remap.get(wire.id) ?? newId('wire'),
      source: { ...wire.source, elementId: remap.get(wire.source.elementId) ?? wire.source.elementId },
      target: { ...wire.target, elementId: remap.get(wire.target.elementId) ?? wire.target.elementId },
    }))
    connectionsRef.current = [...connectionsRef.current, ...copiedWires]
    sheetConnectionsRef.current[activeSheet] = connectionsRef.current
    setConnections(connectionsRef.current)
    graph.addCells(pasted)
    setSelected(pasted.filter((cell) => cell.isElement()).map((cell) => String(cell.id)))
    setStatus(`${pasted.length} elemento(s) pegado(s) con identificadores nuevos`)
  }

  function adjustZoom(next: number) {
    const value = Math.min(2.5, Math.max(0.4, next))
    paperRef.current?.scale(value)
    setZoomValue(value)
  }

  function focusLibrarySearch() {
    if (leftTab === 'Biblioteca') {
      librarySearchInputRef.current?.focus()
      return
    }
    focusLibrarySearchAfterOpenRef.current = true
    setLeftTab('Biblioteca')
  }

  function selectLibraryCategory(category: LibraryCategory) {
    setSelectedLibraryId(category.libraryId)
    setSelectedCategoryId(category.id)
    setExpandedLibraryIds((current) => new Set(current).add(category.libraryId))
    setExpandedCategoryIds((current) => {
      const next = new Set(current)
      let parentId = category.parentId
      while (parentId) {
        next.add(parentId)
        parentId = libraryRegistry.categories.find((item) => item.id === parentId)?.parentId ?? null
      }
      return next
    })
  }

  function renderLibraryCategoryNodes(libraryId: string, parentId: string | null, depth = 0): ReactNode {
    return libraryRegistry.categories
      .filter((category) => category.libraryId === libraryId && category.parentId === parentId)
      .sort((a, b) => a.order - b.order)
      .map((category) => {
        const hasChildren = libraryRegistry.categories.some((item) => item.parentId === category.id)
        const expanded = expandedCategoryIds.has(category.id)
        return <div className="cad-library-category-branch" key={category.id}>
          <div className={`cad-library-category-row ${selectedCategoryId === category.id ? 'selected' : ''}`} style={{ paddingLeft: `${depth * 11}px` }}>
            {hasChildren
              ? <button type="button" className="cad-library-toggle" aria-label={`${expanded ? 'Contraer' : 'Expandir'} ${category.name}`} aria-expanded={expanded} onClick={() => setExpandedCategoryIds((current) => { const next = new Set(current); if (next.has(category.id)) next.delete(category.id); else next.add(category.id); return next })}>{expanded ? '▾' : '▸'}</button>
              : <span className="cad-library-toggle-spacer"/>}
            <button type="button" className="cad-library-category-select" aria-pressed={selectedCategoryId === category.id} onClick={() => selectLibraryCategory(category)}>
              <span>{category.name}</span><small>{countInCategory(category.id)}</small>
            </button>
          </div>
          {hasChildren && expanded && <div className="cad-library-category-children">{renderLibraryCategoryNodes(libraryId, category.id, depth + 1)}</div>}
        </div>
      })
  }

  // Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        historyStep(event.shiftKey ? 1 : -1)
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        historyStep(1)
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        removeSelected()
      } else if (event.key.toLowerCase() === 'r' && selected.length) {
        rotateSelected()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selected, historyStep, removeSelected, rotateSelected])

  const activeSheetObj = sheets.find((s) => s.id === activeSheet)

  return (
    <>
    {screen === 'components' && <ComponentStudio onBack={() => setScreen('editor')} />}
    <div className="studio-visio" style={screen === 'components' ? { display: 'none' } : undefined} aria-hidden={screen === 'components'}>
      {/* 1. TOP WINDOW BAR (Logo, Project Title, Search, Window Controls) */}
      <header className="win-titlebar">
        <div className="win-titlebar-left">
          <div className="app-logo">
            <svg className="app-logo-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path
                d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>AeroCircuit Studio</span>
          </div>
        </div>

        <div className="win-titlebar-center">
          <span>{title}</span>
          {projectId === DEMO_PROJECT_CONFIG.id && <strong className="demo-safety-label">DEMO — NO VALIDADO PARA MANTENIMIENTO</strong>}
        </div>

        <div className="win-titlebar-right">
          <div className="search-project-input">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <circle cx="11" cy="11" r="8" strokeWidth="2" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              placeholder="Buscar en el proyecto (Ctrl + F)"
              value={projectSearchQuery}
              onChange={(e) => setProjectSearchQuery(e.target.value)}
            />
          </div>
          <button className="help-btn" title="Ayuda técnica y documentación" onClick={() => setActiveRibbonTab('Ayuda')}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <circle cx="12" cy="12" r="10" strokeWidth="2" />
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" strokeWidth="2" strokeLinecap="round" />
              <line x1="12" y1="17" x2="12.01" y2="17" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
          <div className="win-controls">
            <button className="win-btn" title="Minimizar">🗕</button>
            <button className="win-btn" title="Maximizar">🗖</button>
            <button className="win-btn" title="Cerrar">✕</button>
          </div>
        </div>
      </header>

      {/* 2. RIBBON MENU TABS */}
      <nav className="ribbon-tabs-bar" aria-label="Pestañas principales">
        {['Archivo', 'Inicio', 'Insertar', 'Biblioteca', 'Diseño', 'Herramientas', 'Interacción', 'Simulación', 'Troubleshooting', 'Ver', 'Ayuda'].map(
          (tabName) => (
            <button
              key={tabName}
              className={`ribbon-tab ${activeRibbonTab === tabName ? 'active' : ''}`}
              aria-pressed={activeRibbonTab === tabName}
              onClick={() => {
                setActiveRibbonTab(tabName)
                if (tabName === 'Biblioteca') setLeftTab('Biblioteca')
              }}
            >
              {tabName}
              {tabName === 'Archivo' && <span style={{ fontSize: '9px', marginLeft: '2px' }}>▾</span>}
            </button>
          )
        )}
        <button
          className="ribbon-tab-special"
          onClick={() => setScreen('components')}
          disabled={isDesignLocked}
          title="Abrir editor y catálogo de componentes"
        >
          ⚙ Estudio de Componentes
        </button>
      </nav>

      {/* 3. Ribbon contextual: cada pestaña expone únicamente sus grupos. */}
      {![ 'Interacción', 'Simulación', 'Troubleshooting' ].includes(activeRibbonTab) && <section className="ribbon-container" aria-label={`Cinta ${activeRibbonTab}`}>
        {/* Archivo / Portapapeles */}
        {activeRibbonTab === 'Archivo' && <div className="ribbon-group">
          <div className="ribbon-group-content">
            <button className="ribbon-btn-large" onClick={createNewProject}>
              <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              <span>Nuevo</span>
            </button>
            <button className="ribbon-btn-large" onClick={() => fileInputRef.current?.click()}>
              <svg viewBox="0 0 24 24"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2z"/></svg>
              <span>Abrir</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(event) => {
                void openProject(event.target.files?.[0])
                event.target.value = ''
              }}
            />
    <button className="ribbon-btn-large" onClick={() => saveProject()}>
              <svg viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
              <span>Guardar</span>
            </button>
            <button className="ribbon-btn-large" onClick={() => saveProject(true)}>
              <svg viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>
              <span>Guardar<br/>como</span>
            </button>
            <button className="ribbon-btn-large" onClick={exportSvg} title="Descargar hoja actual en SVG">
              <svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>SVG</span>
            </button>
            <button className="ribbon-btn-large" onClick={exportPdf} title="Imprimir hoja actual o guardar como PDF desde el navegador"><span>PDF</span></button>
          </div>
          <div className="ribbon-group-title">Archivo</div>
        </div>}

        {/* Portapapeles (Cortar, Copiar, Pegar) */}
        {activeRibbonTab === 'Inicio' && <div className="ribbon-group">
          <div className="ribbon-group-content">
            <div className="ribbon-btn-stack">
              <button className="ribbon-btn-small" onClick={() => { copySelected(); removeSelected() }} disabled={!selected.length}>
                <svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>
                <span>Cortar</span>
              </button>
              <button className="ribbon-btn-small" onClick={copySelected} disabled={!selected.length}>
                <svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                <span>Copiar</span>
              </button>
              <button className="ribbon-btn-small" onClick={() => { copySelected(); pasteSelected() }} disabled={!selected.length} title="Duplicar selección"><span>Duplicar</span></button>
              <button className="ribbon-btn-small" onClick={pasteSelected} disabled={!clipboardAvailable}>
                <svg viewBox="0 0 24 24"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg>
                <span>Pegar</span>
              </button>
            </div>
          </div>
          <div className="ribbon-group-title">Portapapeles</div>
        </div>}

        {/* Herramientas de Puntero / Selección */}
        {activeRibbonTab === 'Inicio' && <div className="ribbon-group">
          <div className="ribbon-group-content">
            <button
              className={`ribbon-btn-large ${activeTool === 'select' ? 'active' : ''}`}
              onClick={() => setActiveTool('select')}
            >
              <svg viewBox="0 0 24 24"><path d="M3 3l7 18 3-7 7-3L3 3z"/></svg>
              <span>Seleccionar</span>
            </button>
            <button
              className="ribbon-btn-large"
              disabled
              title="Selección por área aún no implementada"
            >
              <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="3 3"/></svg>
              <span>Seleccionar<br/>área</span>
            </button>
          </div>
          <div className="ribbon-group-title">Herramientas</div>
        </div>}

        {/* Insertar (Símbolo, Conector, Texto, Nota, Referencia) */}
        {activeRibbonTab === 'Insertar' && <div className="ribbon-group">
          <div className="ribbon-group-content">
            <button
              className="ribbon-btn-large"
              onClick={() => {
                if (allSymbols[0]) addDefinition(allSymbols[0])
              }}
            >
              <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="3" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="21"/></svg>
              <span>Símbolo</span>
            </button>
            <button
              className="ribbon-btn-large"
              onClick={addJunction}
              title="Añadir unión o conector explícito"
            >
              <svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><line x1="6" y1="9" x2="18" y2="15"/></svg>
              <span>Unión explícita</span>
            </button>
            <button className="ribbon-btn-large" disabled title="Herramienta de texto aún no implementada">
              <svg viewBox="0 0 24 24"><polyline points="4 7 4 4 20 4 20 7"/><line x1="12" y1="4" x2="12" y2="20"/></svg>
              <span>Texto</span>
            </button>
            <button className="ribbon-btn-large" disabled title="Notas de ingeniería aún no implementadas">
              <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
              <span>Nota</span>
            </button>
            <button className="ribbon-btn-large" disabled title="Referencias cruzadas aún no implementadas">
              <svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              <span>Referencia</span>
            </button>
          </div>
          <div className="ribbon-group-title">Insertar</div>
        </div>}

        {/* Organizar (Alinear, Distribuir, Orden) */}
        {activeRibbonTab === 'Inicio' && <div className="ribbon-group">
          <div className="ribbon-group-content">
            <button className="ribbon-btn-large" disabled title="Alineación aún no implementada">
              <svg viewBox="0 0 24 24"><line x1="21" y1="10" x2="3" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="21" y1="18" x2="3" y2="18"/></svg>
              <span>Alinear</span>
            </button>
            <button className="ribbon-btn-large" disabled title="Distribución aún no implementada">
              <svg viewBox="0 0 24 24"><rect x="3" y="3" width="4" height="18"/><rect x="10" y="3" width="4" height="18"/><rect x="17" y="3" width="4" height="18"/></svg>
              <span>Distribuir</span>
            </button>
            <button className="ribbon-btn-large" disabled title="Orden de capas aún no implementado">
              <svg viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
              <span>Orden</span>
            </button>
          </div>
          <div className="ribbon-group-title">Organizar</div>
        </div>}

        {/* Transformar (Girar, Reflejar) */}
        {activeRibbonTab === 'Inicio' && <div className="ribbon-group">
          <div className="ribbon-group-content">
            <button className="ribbon-btn-large" onClick={rotateSelected} disabled={!selected.length}>
              <svg viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
              <span>Girar</span>
            </button>
            <button className="ribbon-btn-large" onClick={() => reflectSelected('x')} disabled={!selected.length}>
              <svg viewBox="0 0 24 24"><line x1="12" y1="2" x2="12" y2="22"/><polygon points="8 7 3 12 8 17 8 7"/><polygon points="16 7 21 12 16 17 16 7"/></svg>
              <span>Reflejar</span>
            </button>
          </div>
          <div className="ribbon-group-title">Transformar</div>
        </div>}

        {/* Opciones de Rejilla y Guías */}
        {activeRibbonTab === 'Diseño' && <>
        <div className="ribbon-group">
          <div className="ribbon-group-content">
            <div className="ribbon-options-column">
              <label className="ribbon-checkbox">
                <input
                  type="checkbox"
                  checked={showGrid}
                  onChange={(e) => setShowGrid(e.target.checked)}
                />
                <span>Cuadrícula</span>
              </label>
              <label className="ribbon-checkbox">
                <input
                  type="checkbox"
                  checked={snapEnabled}
                  onChange={(e) => setSnapEnabled(e.target.checked)}
                />
                <span>Ajustar a cuadrícula</span>
              </label>
              <label className="ribbon-checkbox">
                <input
                  type="checkbox"
                  checked={showGuides}
                  onChange={(e) => setShowGuides(e.target.checked)}
                />
                <span>Guías</span>
              </label>
            </div>
          </div>
          <div className="ribbon-group-title">Hoja y cuadrícula</div>
        </div>
        <div className="ribbon-group">
          <div className="ribbon-group-content">
            <button className="ribbon-btn-large" disabled title="La configuración de tamaño de hoja aún no está implementada"><span>Tamaño de hoja<br/>Pendiente</span></button>
          </div>
          <div className="ribbon-group-title">Configuración de hoja</div>
        </div>
        </>}

        {/* Biblioteca: acceso al árbol compartido de bibliotecas del CAD. */}
        {activeRibbonTab === 'Biblioteca' && <>
          <div className="ribbon-group">
            <div className="ribbon-group-content">
              <button className="ribbon-btn-large" onClick={() => setLeftTab('Biblioteca')}><span>Abrir panel<br/>Biblioteca</span></button>
              <button className="ribbon-btn-large" onClick={focusLibrarySearch}><span>Buscar<br/>símbolos</span></button>
              <button className="ribbon-btn-large" onClick={() => { setLeftTab('Biblioteca'); setSelectedLibraryId('all'); setSelectedCategoryId(null) }}><span>Todos los<br/>símbolos</span></button>
              <button className="ribbon-btn-large" onClick={() => setScreen('components')} disabled={isDesignLocked} title={isDesignLocked ? 'Cambie a Diseño para administrar bibliotecas' : 'Abrir el Estudio de Componentes'}><span>Administrar<br/>bibliotecas</span></button>
            </div>
            <div className="ribbon-group-title">Bibliotecas</div>
          </div>
          <div className="ribbon-group ribbon-info-group" role="note">
            <div className="ribbon-group-content"><span>La búsqueda y las categorías se encuentran en el panel Biblioteca. Las asociaciones organizan el catálogo; no restringen el esquema.</span></div>
            <div className="ribbon-group-title">Uso del catálogo</div>
          </div>
        </>}

        {/* Herramientas disponibles y herramientas futuras claramente separadas. */}
        {activeRibbonTab === 'Herramientas' && <>
          <div className="ribbon-group ribbon-info-group" role="note">
            <div className="ribbon-group-content"><span>Disponibles: seleccionar y mover símbolos en el lienzo; insertar uniones explícitas desde Insertar.</span></div>
            <div className="ribbon-group-title">Herramientas actuales</div>
          </div>
          <div className="ribbon-group">
            <div className="ribbon-group-content">
              <button className="ribbon-btn-large" disabled title="La especificación de conexiones está pendiente de aprobación; consulte ADR-009"><span>Conductores<br/>Pendiente</span></button>
              <button className="ribbon-btn-large" disabled title="La especificación de conexiones está pendiente de aprobación; consulte ADR-009"><span>Tuberías y ductos<br/>Pendiente</span></button>
              <button className="ribbon-btn-large" disabled title="Las derivaciones especializadas no están implementadas"><span>Derivaciones<br/>Pendiente</span></button>
            </div>
            <div className="ribbon-group-title">Conexiones futuras</div>
          </div>
        </>}

        {/* Zoom y paneles visibles. */}
        {activeRibbonTab === 'Ver' && <>
        <div className="ribbon-group">
          <div className="ribbon-group-content">
            <div className="ribbon-zoom-box">
              <select
                value={`${Math.round(zoom * 100)}%`}
                onChange={(e) => adjustZoom(parseInt(e.target.value, 10) / 100)}
              >
                <option value="50%">50 %</option>
                <option value="75%">75 %</option>
                <option value="100%">100 %</option>
                <option value="125%">125 %</option>
                <option value="150%">150 %</option>
                <option value="200%">200 %</option>
              </select>
              <button
                className="ribbon-btn-small"
                onClick={() => adjustZoom(zoom / 1.15)}
                title="Reducir zoom"
              >
                <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
              </button>
              <button
                className="ribbon-btn-small"
                onClick={() => adjustZoom(zoom * 1.15)}
                title="Aumentar zoom"
              >
                <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
              </button>
            </div>
          </div>
          <div className="ribbon-group-title">Zoom</div>
        </div>
        <div className="ribbon-group">
          <div className="ribbon-group-content">
            <div className="ribbon-btn-stack">
              <button className="ribbon-btn-small" onClick={() => setLeftTab('Biblioteca')}>Biblioteca</button>
              <button className="ribbon-btn-small" onClick={() => setLeftTab('Navegador')}>Navegador</button>
              <button className="ribbon-btn-small" onClick={() => setLeftTab('Proyecto')}>Proyecto</button>
            </div>
            <div className="ribbon-btn-stack">
              <button className="ribbon-btn-small" onClick={() => setActiveInspectorTab('Propiedades')}>Propiedades</button>
              <button className="ribbon-btn-small" onClick={() => setActiveInspectorTab('Información')}>Información</button>
            </div>
          </div>
          <div className="ribbon-group-title">Paneles</div>
        </div>
        <div className="ribbon-group">
          <div className="ribbon-group-content ribbon-options-column">
            <label className="ribbon-checkbox" title="Efecto de presentación; no representa un cálculo físico"><input type="checkbox" checked={wireAnimationEnabled} onChange={(event) => setWireAnimationEnabled(event.target.checked)} /><span>Animación visual de conexiones</span></label>
            {wireAnimationEnabled && <div className="wire-animation-options" aria-label="Opciones de animación visual"><label>Color <input aria-label="Color de animación" type="color" value={wireAnimationColor} onChange={(event) => setWireAnimationColor(event.target.value)} /></label><label>Velocidad <input aria-label="Velocidad de animación" type="range" min="0.4" max="3" step="0.1" value={wireAnimationSpeed} onChange={(event) => setWireAnimationSpeed(Number(event.target.value))} /></label><select aria-label="Estado visual de conexión" value={wireVisualState} onChange={(event) => setWireVisualState(event.target.value as WireVisualState)}><option value="active">Activa · visual</option><option value="indeterminate">Indeterminada</option><option value="inactive">Inactiva</option></select><select aria-label="Dirección de animación" value={wireAnimationDirection} onChange={(event) => setWireAnimationDirection(event.target.value as 'forward' | 'reverse')}><option value="forward">Dirección A</option><option value="reverse">Dirección B</option></select><small>Solo visual; no calcula corriente, caudal ni señales.</small></div>}
          </div>
          <div className="ribbon-group-title">Vista superpuesta</div>
        </div>
        </>}

        {activeRibbonTab === 'Ayuda' && <>
          <div className="ribbon-group ribbon-info-group" role="note"><div className="ribbon-group-content"><strong>Documentación del proyecto</strong><span>docs/ARQUITECTURA.md · docs/PLAN_INCREMENTAL.md · docs/REGISTRO_ACEPTACION_FUNCIONAL.md</span></div><div className="ribbon-group-title">Guías</div></div>
          <div className="ribbon-group ribbon-info-group" role="note"><div className="ribbon-group-content"><strong>Limitaciones</strong><span>Simulación física, diagnóstico automático y herramientas especializadas de conductores/tuberías no están implementados.</span></div><div className="ribbon-group-title">Información técnica</div></div>
        </>}
      </section>}

      {activeRibbonTab === 'Interacción' && <InteractionRibbon state={selectedRuntimeState} events={interactionEvents} onAction={dispatchInteraction} onReset={resetInteraction} />}
      {(activeRibbonTab === 'Simulación' || activeRibbonTab === 'Troubleshooting') && <section className="ribbon-container interaction-ribbon" role="status"><div className="interaction-safety-note">{activeRibbonTab.toUpperCase()} · Pendiente de una fase posterior. No se ejecuta simulación física ni diagnóstico de fallas.</div></section>}
      {pendingSeriesInsertion && <section className="series-insertion-preview" role="dialog" aria-label="Vista previa de inserción en serie">
        <div><strong>Vista previa · Insertar en serie sobre {pendingSeriesInsertion.wireId}</strong><p>La conexión original se dividirá en dos conductores con terminales identificados.</p></div>
        <svg viewBox={`0 0 ${pendingSeriesInsertion.definition.width ?? 90} ${pendingSeriesInsertion.definition.height ?? 80}`} role="img" aria-label={`Símbolo ${pendingSeriesInsertion.definition.name}`}>
          <path d={pendingSeriesInsertion.definition.svgPath} fill="none" stroke="#173b48" strokeWidth="2.2" />
        </svg>
        <div className="series-insertion-ports">
          {pendingSeriesInsertion.portPairs.length === 1 ? <span>Terminales: {pendingSeriesInsertion.portPairs[0]!.join(' ↔ ')}</span> : <label>Par de terminales
            <select aria-label="Par de terminales para inserción" value={pendingSeriesInsertion.selectedPortPair} onChange={(event) => setPendingSeriesInsertion({ ...pendingSeriesInsertion, selectedPortPair: event.target.value })}>
              <option value="">Seleccione un par</option>
              {pendingSeriesInsertion.portPairs.map((pair) => <option key={pair.join('|')} value={pair.join('|')}>{pair.join(' ↔ ')}</option>)}
            </select>
          </label>}
          <span>Posición: {Math.round(pendingSeriesInsertion.position.x)}, {Math.round(pendingSeriesInsertion.position.y)} · {pendingSeriesInsertion.angle}°</span>
        </div>
        <button onClick={confirmSeriesInsertion} disabled={!pendingSeriesInsertion.selectedPortPair}>Insertar</button>
        <button onClick={() => setPendingSeriesInsertion(null)}>Cancelar</button>
      </section>}

      {/* 4. MAIN WORKSPACE WITH 3-COLUMN SPLIT */}
      <div className="main-workspace">
        {/* PANEL IZQUIERDO: Biblioteca, Navegador, Proyecto */}
        <aside className="left-panel">
          {/* Header con 3 pestañas */}
          <div className="panel-tab-header">
            {(['Biblioteca', 'Navegador', 'Proyecto'] as const).map((tabItem) => (
              <button
                key={tabItem}
                className={`panel-tab-btn ${leftTab === tabItem ? 'active' : ''}`}
                onClick={() => setLeftTab(tabItem)}
              >
                {tabItem}
              </button>
            ))}
          </div>

          {leftTab === 'Biblioteca' && (
            <>
              {/* Buscador de símbolos */}
              <div className="panel-search-bar">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b">
                  <circle cx="11" cy="11" r="8" strokeWidth="2" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" strokeWidth="2" />
                </svg>
                <input
                  ref={librarySearchInputRef}
                  placeholder="Buscar símbolos..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              {libraryState.error && <div className="cad-library-error" role="alert">Registro de bibliotecas no disponible: {libraryState.error}</div>}
              <div className="cad-library-shortcuts">
                <button type="button" aria-pressed={selectedLibraryId === 'all'} onClick={() => { setSelectedLibraryId('all'); setSelectedCategoryId(null) }}>Todos los símbolos <small>{catalog.components.length}</small></button>
                <button type="button" aria-pressed={selectedLibraryId === 'unclassified'} onClick={() => { setSelectedLibraryId('unclassified'); setSelectedCategoryId(null) }}>Sin clasificar <small>{unclassifiedMasterIds.size}</small></button>
              </div>
              <div className="cad-library-tree" aria-label="Bibliotecas de símbolos">
                {activeLibraries.map((library) => {
                  const expanded = expandedLibraryIds.has(library.id)
                  const selected = selectedLibraryId === library.id && selectedCategoryId === null
                  const categories = libraryRegistry.categories.filter((item) => item.libraryId === library.id && item.parentId === null)
                  return <section className="cad-library-tree-item" key={library.id}>
                    <div className={`cad-library-tree-header ${selected ? 'selected' : ''}`}>
                      <button type="button" className="cad-library-toggle" aria-label={`${expanded ? 'Contraer' : 'Expandir'} biblioteca ${library.name}`} aria-expanded={expanded} onClick={() => setExpandedLibraryIds((current) => { const next = new Set(current); if (next.has(library.id)) next.delete(library.id); else next.add(library.id); return next })}>{expanded ? '▾' : '▸'}</button>
                      <button type="button" className="cad-library-select" aria-pressed={selected} onClick={() => { setSelectedLibraryId(library.id); setSelectedCategoryId(null) }}>{library.name}<small>{countInLibrary(library.id)}</small></button>
                    </div>
                    {expanded && <div className="cad-library-category-list">{categories.length ? renderLibraryCategoryNodes(library.id, null) : <p className="cad-library-empty-tree">Sin categorías</p>}</div>}
                  </section>
                })}
                {activeLibraries.length === 0 && <p className="cad-library-empty-tree">No hay bibliotecas activas.</p>}
              </div>

              {/* Galería de representaciones SVG asociadas a la selección */}
              <div className="symbol-gallery-panel">
                <div className="symbol-gallery-header">
                  <span title={librarySelectionLabel}>{librarySelectionLabel}</span>
                  <span style={{ fontSize: '10px' }}>({filtered.length})</span>
                </div>
                <div className="symbol-grid">
                  {filtered.map((stencil) => (
                    <div
                      key={stencil.id}
                      className="symbol-grid-card"
                      draggable={!isDesignLocked}
                      onDragStart={(e) =>
                        e.dataTransfer.setData('application/aerocircuit-symbol', stencil.id)
                      }
                      onClick={() => addDefinition(stencil)}
                      aria-disabled={isDesignLocked}
                      title={`Insertar ${stencil.name} · representación Nivel ${stencil.level ?? 'sin definir'} · ${stencil.catalogComponentId ?? stencil.id}`}
                    >
                      <svg viewBox={`0 0 ${stencil.width ?? 90} ${stencil.height ?? 80}`}>
                        <path
                          d={stencil.svgPath}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span>{stencil.name}</span>
                      <small>Nivel {stencil.level ?? 'sin definir'}</small>
                    </div>
                  ))}
                  {!filtered.length && <div className="cad-library-empty-results" role="status">
                    <span>{queryText ? 'No hay símbolos que coincidan con la búsqueda global.' : selectedCategoryId ? 'Esta categoría no tiene símbolos asociados.' : selectedLibraryId === 'unclassified' ? 'No hay símbolos sin clasificar.' : selectedLibraryId !== 'all' ? 'Esta biblioteca no tiene símbolos asociados.' : 'El catálogo no contiene símbolos.'}</span>
                    {selectedLibraryId !== 'all' && <button type="button" onClick={() => { setSelectedLibraryId('all'); setSelectedCategoryId(null) }}>Ir a Todos los símbolos</button>}
                  </div>}
                </div>
              </div>
            </>
          )}

          {leftTab === 'Navegador' && (
            <div style={{ padding: '16px', fontSize: '12px', color: '#64748b' }}>
              <strong>Navegador de Componentes</strong>
              <p style={{ marginTop: '8px' }}>
                {cells.length} elementos en la hoja activa.
              </p>
              <ul style={{ listStyle: 'none', marginTop: '10px', paddingLeft: 0 }}>
                {cells.map((cell) => (
                  <li
                    key={cell.id}
                    style={{
                      padding: '4px 6px',
                      cursor: 'pointer',
                      borderRadius: '3px',
                      background: selected.includes(String(cell.id)) ? '#e0f2fe' : 'transparent',
                    }}
                    onClick={() => setSelected([String(cell.id)])}
                  >
                    ● {String(cell.get('attrs/label/text') || cell.id)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {leftTab === 'Proyecto' && (
            <div style={{ padding: '16px', fontSize: '12px', color: '#475569' }}>
              <strong>Estructura del Proyecto</strong>
              <div style={{ marginTop: '10px' }}>
                {projectId === DEMO_PROJECT_CONFIG.id && <strong className="demo-safety-label">DEMO — NO VALIDADO PARA MANTENIMIENTO</strong>}
                <div>Proyecto: <b>{title}</b></div>
                <div>Total Hojas: <b>{sheets.length}</b></div>
              </div>
            </div>
          )}
        </aside>

        {/* LIENZO CENTRAL TÉCNICO BLANCO CON REGLAS Y PESTAÑAS DE HOJAS */}
        <section className="center-canvas-area">
          {/* Pestañas de Hojas de Diferentes Niveles */}
          <div className="canvas-sheet-tabs">
            <button className="home-sheet-btn" title="Vista de inicio / portada">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" strokeWidth="2" />
                <polyline points="9 22 9 12 15 12 15 22" strokeWidth="2" />
              </svg>
            </button>
            {sheets.map((sheet) => (
              <div
                key={sheet.id}
                className={`canvas-sheet-tab ${activeSheet === sheet.id ? 'active' : ''}`}
                onClick={() => switchSheet(sheet.id)}
              >
                <span>{sheet.name}</span>
                {sheets.length > 1 && (
                  <span
                    className="close-tab"
                    aria-disabled={isDesignLocked}
                    onClick={(e) => {
                      e.stopPropagation()
                      if (!isDesignLocked) removeSheet(sheet.id)
                    }}
                  >
                    ×
                  </span>
                )}
              </div>
            ))}
            <button className="add-sheet-tab-btn" onClick={addSheet} title="Nueva Hoja Técnica" disabled={isDesignLocked}>
              ＋
            </button>
          </div>

          {/* Reglas Técnicas y Contenedor del Lienzo */}
          <div className="canvas-container-with-rulers">
            {/* Regla Superior */}
            <div className="ruler-top">
              {[0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700].map(
                (coord) => (
                  <span key={coord} style={{ left: `${coord * 1.5 + 20}px` }}>
                    {coord}
                  </span>
                )
              )}
            </div>

            <div className="canvas-body-layout">
              {/* Regla Lateral Izquierda */}
              <div className="ruler-left">
                {[0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500].map((coord) => (
                  <span key={coord} style={{ top: `${coord * 1.5}px` }}>
                    {coord}
                  </span>
                ))}
              </div>

              {/* Viewport de Dibujo JointJS */}
              <div
                className={`paper-wrapper ${showGrid ? 'has-grid' : ''}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={onDrop}
              >
                <div className="joint-paper-host" ref={canvasRef} />
              </div>
            </div>
          </div>

          {/* Panel Inferior de Mensajes, Validaciones y Referencias */}
          <div className="bottom-dock-panel">
            <div className="dock-tab-header">
              <button
                className={`dock-tab-btn ${bottomDockTab === 'mensajes' ? 'active' : ''}`}
                onClick={() => setBottomDockTab('mensajes')}
              >
                <span>Mensajes (0)</span>
              </button>
              <button
                className={`dock-tab-btn ${bottomDockTab === 'validacion' ? 'active' : ''}`}
                onClick={() => setBottomDockTab('validacion')}
              >
                <span style={{ color: '#10b981' }}>●</span>
                <span>Validación (0)</span>
              </button>
              <button
                className={`dock-tab-btn ${bottomDockTab === 'referencias' ? 'active' : ''}`}
                onClick={() => setBottomDockTab('referencias')}
              >
                <span>Referencias (0)</span>
              </button>
            </div>
            <div className="dock-content-table">
              <table className="dock-table">
                <thead>
                  <tr>
                    <th style={{ width: '80px' }}>Tipo</th>
                    <th style={{ width: '120px' }}>Ubicación</th>
                    <th>Descripción</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ color: '#0284c7' }}>Info</td>
                    <td>{activeSheetObj?.name || 'Hoja 3'}</td>
                    <td>{projectId === DEMO_PROJECT_CONFIG.id ? 'DEMO — NO VALIDADO PARA MANTENIMIENTO · Sin procedencia técnica verificada.' : status}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* INSPECTOR DERECHO: Propiedades, Información */}
        <aside className="right-inspector-panel">
          <div className="inspector-tab-header">
            {(['Propiedades', 'Información'] as const).map((tabItem) => (
              <button
                key={tabItem}
                className={`inspector-tab-btn ${activeInspectorTab === tabItem ? 'active' : ''}`}
                onClick={() => setActiveInspectorTab(tabItem)}
              >
                {tabItem}
              </button>
            ))}
          </div>

          <div className="inspector-scroll-area">
            {selected.length === 0 ? (
              <div className="empty-inspector" role="status"><strong>Sin componente seleccionado</strong><p>Seleccione un símbolo para consultar y editar los datos almacenados en su definición e instancia.</p></div>
            ) : selected.length > 1 ? (
              <div className="empty-inspector" role="status"><strong>{selected.length} elementos seleccionados</strong><p>La edición conjunta de propiedades no está disponible.</p></div>
            ) : !selectedData ? (
              <div className="empty-inspector" role="status"><strong>Elemento gráfico seleccionado</strong><p>Este elemento no tiene una ficha de componente asociada.</p></div>
            ) : activeInspectorTab === 'Propiedades' ? (
              <>
                <section className="inspector-accordion"><div className="accordion-header">Componente</div><div className="accordion-body">
                  <label className="prop-row"><span className="prop-label">Etiqueta</span><input disabled={isDesignLocked} aria-label="Etiqueta de instancia" value={selectedData.tag ?? ''} onChange={(event) => updateSelectedTag(event.target.value)} /></label>
                  <div className="prop-row"><span className="prop-label">Nombre</span><span className="prop-value">{selectedData.name ?? 'Sin nombre'}</span></div>
                  <div className="prop-row"><span className="prop-label">Definición</span><span className="prop-value">{selectedData.definitionId ?? 'Sin ID'}</span></div>
                  <div className="prop-row"><span className="prop-label">Dominio</span><span className="prop-value">{selectedData.domain ?? 'unknown'}</span></div>
                  <div className="prop-row"><span className="prop-label">ATA</span><span className="prop-value">{selectedData.ata?.length ? selectedData.ata.join(', ') : 'Sin ATA'}</span></div>
                  <div className="prop-row"><span className="prop-label">Nivel</span><span className="prop-value">{selectedData.symbolLevel ?? 'Sin definir'}</span></div>
                  <div className="prop-row"><span className="prop-label">Estado</span><span className="prop-status-tag">{selectedData.validationStatus ?? 'unvalidated'}</span></div>
                </div></section>
                <section className="inspector-accordion"><div className="accordion-header">Terminales ({selectedData.ports?.length ?? 0})</div><div className="accordion-body">{selectedData.ports?.map((port) => <div className="prop-row" key={port.id}><span className="prop-label">{port.label || port.id}</span><span className="prop-value">{port.domain} · {port.interfaceId ?? 'interfaz sin definir'}</span></div>)}</div></section>
                <section className="inspector-accordion"><div className="accordion-header">Propiedades de instancia</div><div className="accordion-body">{Object.entries(selectedData.properties ?? {}).length ? Object.entries(selectedData.properties ?? {}).map(([key, value]) => <label className="prop-row" key={key}><span className="prop-label">{key}</span><input disabled={isDesignLocked} aria-label={`Propiedad ${key}`} value={value == null ? '' : String(value)} placeholder="Sin dato" onChange={(event) => updateSelectedProperty(key, event.target.value)} /></label>) : <span className="prop-value">Sin propiedades con valor definido.</span>}</div></section>
                {(() => {
                  const relayModel = [...AERONAUTICAL_RELAY_MODELS, ...BOEING_WDM_RELAY_MODELS].find((m) => m.id === selectedData.definitionId)
                  if (!relayModel) return null
                  const rawData = selectedCell?.get('componentData') as { deviceInstanceId?: string; symbolUseId?: string; representationRole?: string } | undefined
                  const devId = rawData?.deviceInstanceId ?? (selectedData.tag ? `dev-${selectedData.tag}` : `dev-${String(selectedCell?.id ?? 'rel')}`)
                  const allSheetInstances = sheets.flatMap((sheet) => {
                    const list = sheet.id === activeSheet ? _componentInstances : (sheetComponentsRef.current[sheet.id] ?? [])
                    return list.filter((inst) => inst.deviceInstanceId === devId).map((inst) => ({ sheet, inst }))
                  })
                  return (
                    <section className="inspector-accordion" aria-label="Dispositivo compuesto">
                      <div className="accordion-header">Dispositivo compuesto ({selectedData.tag ?? devId})</div>
                      <div className="accordion-body">
                        <div className="prop-row"><span className="prop-label">deviceInstanceId</span><span className="prop-value">{devId}</span></div>
                        {rawData?.symbolUseId && <div className="prop-row"><span className="prop-label">symbolUseId</span><span className="prop-value">{rawData.symbolUseId}</span></div>}
                        <div className="prop-row"><span className="prop-label">Insertar representación</span></div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {relayModel.representations.map((rep) => (
                            <button
                              key={rep.id}
                              type="button"
                              className="ribbon-btn-small"
                              disabled={isDesignLocked}
                              onClick={() => insertCompositeRepresentation(relayModel, rep.id, devId, selectedData.tag ?? 'K2')}
                            >
                              ＋ {rep.label}
                            </button>
                          ))}
                        </div>
                        <div className="prop-row"><span className="prop-label">Representaciones ({allSheetInstances.length})</span></div>
                        {allSheetInstances.map(({ sheet, inst }) => (
                          <button
                            key={inst.id}
                            type="button"
                            className="ribbon-btn-small"
                            onClick={() => {
                              if (sheet.id !== activeSheet) switchSheet(sheet.id)
                              setSelected([inst.id])
                            }}
                          >
                            {sheet.name} · {inst.representationRole ?? 'rep'} ({inst.symbolUseId ?? inst.id})
                          </button>
                        ))}
                      </div>
                    </section>
                  )
                })()}
              </>
            ) : (
              <section className="inspector-accordion"><div className="accordion-header">Procedencia y revisión</div><div className="accordion-body"><span>{selectedData.definitionVersion ? `Revisión ${selectedData.definitionVersion}` : 'Revisión no especificada'}</span><p>Los valores técnicos sin referencia permanecen desconocidos. La interfaz no valida aeronavegabilidad ni comportamiento físico.</p></div></section>
            )}
          </div>
        </aside>
      </div>

      {/* 5. STATUS BAR INFERIOR */}
      <footer className="win-statusbar">
        <div className="statusbar-left">
          <div className="statusbar-item">
            <i />
            <span>{status}</span>
          </div>
          <div className="statusbar-item">
            <span>Proyecto: {projectId}.acs</span>
          </div>
          <div className="statusbar-item">
            <span>Hoja: {sheets.findIndex((s) => s.id === activeSheet) + 1} de {sheets.length}</span>
          </div>
          <div className="statusbar-item">
            <span>Nivel: {drawingLevel}</span>
          </div>
          <div className="statusbar-item">
            <span>Cuadrícula: 5 mm</span>
          </div>
        </div>

        <div className="statusbar-right">
          <div className="view-layout-icons">
            <span title="Vista normal">▤</span>
            <span title="Vista dividida">▥</span>
            <span title="Pantalla completa">🗖</span>
          </div>
          <div className="zoom-slider-box">
            <button
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              onClick={() => adjustZoom(zoom / 1.1)}
            >
              −
            </button>
            <input
              type="range"
              min="40"
              max="200"
              value={Math.round(zoom * 100)}
              onChange={(e) => adjustZoom(Number(e.target.value) / 100)}
            />
            <button
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              onClick={() => adjustZoom(zoom * 1.1)}
            >
              ＋
            </button>
            <span style={{ minWidth: '40px', textAlign: 'right' }}>{Math.round(zoom * 100)} %</span>
          </div>
        </div>
      </footer>
    </div>
    </>
  )
}
