import type { MutableRefObject } from 'react'
import type Two from 'two.js'
import type { EraserSize } from '../constants/misc'
import type { MapBackdropConfig, MapAnchor } from '../baseTypes/types'
import type { PlaceMarkerInfo } from './placeMarker'
import type { ServerBaseConfig } from '../baseTypes/serverConfig'
import type { LegendPreset } from './legend'
import type { LegendPresetInput } from '../hooks/useLegendPresets'
import type { UseMetaPropertiesApi } from '../hooks/useMetaProperties'
import type { PropertyValue } from '../hooks/usePropertyValuesLoader'
import type { Classification } from './classification'
import type { RuleDraft } from '../utils/classification/ruleDraft'
import type { Overlays } from '../utils/classification/styleOverlay'
import type { RuleWizardApi } from '../hooks/useRuleWizard'
import type { BaseStatus } from '../hooks/useBaseAccess'
import type { AccessRole, BaseAccessRow } from '../utils/baseAccess'

export type SurfacePosition = [number, number]

export type SurfaceGeometry =
    | { type: 'Point'; coordinates: SurfacePosition }
    | { type: 'LineString'; coordinates: SurfacePosition[] }
    | { type: 'Polygon'; coordinates: SurfacePosition[][] }
    | { type: 'MultiLineString'; coordinates: SurfacePosition[][] }
    | { type: 'MultiPolygon'; coordinates: SurfacePosition[][][] }

export type ComponentOrigin = 'drawn' | 'geojson'

export interface ComponentMetadata {
    geometry: SurfaceGeometry
    properties: Record<string, unknown>
}

export interface ComponentRecord {
    id: string
    componentType: string
    objectClass?: 'shape' | 'geo'
    origin?: ComponentOrigin | null
    datasetId?: string | null
    zoomResistant?: boolean | null
    x: number
    y: number
    x1: number
    x2: number
    y1: number
    y2: number
    width: number
    height: number
    fill: string
    stroke: string | null
    linewidth: number | null
    strokeType: string | null
    fillType?: string | null
    textColor: string | null
    opacity?: number | null
    fillColor?: string | null
    strokeOpacity?: number | null
    borderColor?: string | null
    borderWidth?: number | null
    pointRadius?: number | null
    icon?: string | null
    iconSize?: number | null
    legendPresetId?: string | null
    baseId: string | null
    baseName: string | null
    metadata: ComponentMetadata | null
    children: unknown | null
    isDummy: boolean | null
    updatedBy: string | null
    createdAt: number | null
    position?: number | null
}

export type ComponentStore = Record<string, ComponentRecord>

export interface CameraChangeEvent {
    scale: number
    tx: number
    ty: number
}

export interface BaseProps {
    serverBaseConfig?: ServerBaseConfig | null
    serverBase?: BaseAccessRow | null
    loadFailed?: boolean
}

export type SelectedComponent = unknown
export type SelectedGroup = unknown
export type CurrentElement = string

export type HistoryEntry = unknown

export interface BaseContextValue {
    baseId: string
    isPersisted: boolean
    persistBase: () => Promise<string>
    shareBase: (role: AccessRole) => Promise<string>
    stopSharing: () => Promise<void>
    baseStatus: BaseStatus
    isOwner: boolean
    canEdit: boolean
    // What everyone else can do. Null when the base is private.
    publicRole: AccessRole | null
    backgroundBaseId: string | null
    onCreateBase: () => void
    createBaseLoading: boolean
    clearBase: () => void
    beginBaseImport: () => void
    importDataFiles: (files: File[]) => void
    showCanvasNotice: (message: string, durationMs?: number) => void

    twoJSInstance: Two | null
    setTwoJSInstanceInBase: (instance: Two | null) => void
    zuiInBase: unknown
    setZuiInstanceInBase: (zui: unknown) => void

    isPencilMode: boolean
    isArrowDrawMode: boolean
    isTextDrawMode: boolean
    isArrowSelected: boolean
    isRubberMode: boolean
    eraserSize: EraserSize
    isPanMode: boolean
    togglePencilMode: (value: boolean, routed?: boolean) => void
    togglePointer: (value: boolean) => void
    togglePanMode: (value: boolean) => void
    setArrowDrawModeInBase: (value: boolean) => void
    setTextDrawModeInBase: (value: boolean) => void
    setRubberModeInBase: (value: boolean) => void
    setEraserSizeInBase: (value: EraserSize) => void
    cancelPendingElement: () => void
    enableTextDrawMode: (componentType?: 'text' | 'text') => void
    createTextAtSurface: (x: number, y: number) => void
    updateLastAddedElement: (element: unknown) => void

    selectedComponent: SelectedComponent | null
    setSelectedComponentInBase: (component: SelectedComponent | null) => void
    selectedGroup: SelectedGroup | null
    currentElement: CurrentElement | null
    setCurrentElementInBase: (element: CurrentElement | null) => void

    addToLocalComponentStore: (
        id: string,
        type: string,
        componentInfo: ComponentRecord,
        skipHistory?: boolean
    ) => void
    updateComponentVerticesInLocalStore: (
        id: string,
        x: number,
        y: number
    ) => void
    updateComponentBulkPropertiesInLocalStore: (
        id: string,
        update: Partial<ComponentRecord>,
        skipDbWrite?: boolean
    ) => void
    deleteComponentFromLocalStore: (id: string) => void
    deleteBulkComponentsFromLocalStore: (ids: string[]) => void
    stateRefForComponentStore: MutableRefObject<ComponentStore>
    componentStore: ComponentStore

    applyProperty: (
        name: string,
        value: unknown,
        opts?: { preview?: boolean }
    ) => void
    applyGroupProperty: (
        name: string,
        value: unknown,
        opts?: { preview?: boolean }
    ) => void

    legendPresets: LegendPreset[]
    createLegendPreset: (input: LegendPresetInput) => LegendPreset
    updateLegendPreset: (id: string, patch: Partial<LegendPresetInput>) => void
    deleteLegendPreset: (id: string) => void
    applyLegendPresetToSelection: (preset: LegendPreset | null) => void
    legendPresetCounts: Record<string, number>

    classifications: Classification[]
    saveRule: (draft: RuleDraft) => Promise<void>
    // Takes every rule id, highest priority first.
    reorderRules: (ids: readonly string[]) => Promise<void>
    ruleWizard: RuleWizardApi
    // Which rules set what on each object.
    ruleOverlays: Overlays
    removeRule: (id: string) => Promise<void>
    // Objects per class id, and per rule id for those matching no class.
    ruleCounts: ReadonlyMap<string, number>
    loadPropertyValues: (propertyId: string) => Promise<PropertyValue[]>

    meta: UseMetaPropertiesApi

    reorderSelected: (op: 'front' | 'forward' | 'backward' | 'back') => void

    fitToContent: () => boolean

    isElementDragging: boolean

    defaultFill: string
    defaultStrokeColor: string
    defaultLinewidth: number
    defaultStrokeType: string | null
    defaultFillType: string | null
    defaultOpacity: number
    defaultTextColor: string
    defaultTextSize: string
    defaultTextFontFamily: string
    setDefaultLinewidthInBase: (value: number) => void
    setDefaultStrokeTypeInBase: (value: string | null) => void

    showMobileToolbarPanel: boolean
    setShowMobileToolbarPanel: (
        value: boolean | ((prev: boolean) => boolean)
    ) => void

    historyLog: HistoryEntry[]
    historyLogRef: MutableRefObject<HistoryEntry[]>
    bucketLog: HistoryEntry[]
    bucketLogRef: MutableRefObject<HistoryEntry[]>
    recordBatchToHistoryLog: (entries: HistoryEntry[]) => void
    commitBatch: (entries: HistoryEntry[]) => void
    readMapAnchor: () => MapAnchor | null
    geoJsonEditorOpen: boolean
    setGeoJsonEditorOpen: (open: boolean) => void
    undoLastAction: () => void
    redoLastAction: () => void

    goToPlace: (place: MapAnchor, marker?: PlaceMarkerInfo) => void
    zoomStep: number
    backdropReady: boolean
    readBackdropConfig: () => MapBackdropConfig
    captureBackdrop: (width: number, height: number) => Promise<string | null>
}

export interface RandomUsername {
    nickname: string
    firstName: string
    lastName: string
}
