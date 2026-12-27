import { makeLngLatToSurface } from '../../baseTypes/mercator'
import {
    CIRCLE_DEFAULTS,
    CIRCLE_LABEL_COLOR,
    DEFAULT_RESIST,
    ELEMENT_DEFAULTS,
    POINT_COLOR,
    POINT_RADIUS,
} from '../../constants/misc'
import { splitStyle, stylePatch } from './simplestyle'
import type { EditorObjectType } from './simplestyle'
import { surfaceUnitsPerMeter } from '../../baseTypes/mercator'
import { geometryFields } from '../geometry'
import { inferMetaProperties } from './inferMetaProperties'
import type { ImportFeature, LngLatGeometry } from './parseGeoJson'
import type { MapAnchor } from '../../baseTypes/types'
import type {
    ComponentRecord,
    ComponentStore,
    SurfaceGeometry,
    SurfacePosition,
} from '../../types/base'
import type { ParsedImport } from '../importBase'

interface BuildOptions {
    anchor: MapAnchor
    baseId: string
    datasetId: string | null
    userId: string | null
    newId: () => string
}

export function projectGeometry(
    geometry: LngLatGeometry,
    toSurface: (lng: number, lat: number) => { x: number; y: number }
): SurfaceGeometry {
    const p = ([lng, lat]: SurfacePosition): SurfacePosition => {
        const { x, y } = toSurface(lng, lat)
        return [x, y]
    }
    const rings = (r: SurfacePosition[][]): SurfacePosition[][] =>
        r.map((ring) => ring.map(p))
    switch (geometry.type) {
        case 'Point':
            return { type: 'Point', coordinates: p(geometry.coordinates) }
        case 'LineString':
            return {
                type: 'LineString',
                coordinates: geometry.coordinates.map(p),
            }
        case 'Polygon':
            return { type: 'Polygon', coordinates: rings(geometry.coordinates) }
        case 'MultiLineString':
            return {
                type: 'MultiLineString',
                coordinates: rings(geometry.coordinates),
            }
        case 'MultiPolygon':
            return {
                type: 'MultiPolygon',
                coordinates: geometry.coordinates.map(rings),
            }
    }
}

function styleFor(type: EditorObjectType): Partial<ComponentRecord> {
    if (type === 'circle') {
        return {
            fill: CIRCLE_DEFAULTS.fill,
            stroke: CIRCLE_DEFAULTS.fill,
            linewidth: CIRCLE_DEFAULTS.linewidth,
            opacity: CIRCLE_DEFAULTS.opacity,
            textColor: CIRCLE_LABEL_COLOR,
            width: 200,
            height: 200,
        }
    }
    if (type === 'point') {
        return {
            stroke: POINT_COLOR,
            fill: POINT_COLOR,
            linewidth: ELEMENT_DEFAULTS.point.linewidth,
            width: POINT_RADIUS * 2,
            height: POINT_RADIUS * 2,
        }
    }
    const { stroke, linewidth } = ELEMENT_DEFAULTS[type]
    return {
        stroke,
        linewidth,
        fill: type === 'area' ? stroke : 'transparent',
        width: 0,
        height: 0,
    }
}

export function buildRecord(
    feature: {
        componentType: EditorObjectType
        sourceFeatureId: string | null
    },
    id: string,
    geometry: SurfaceGeometry,
    { baseId, datasetId, userId }: Omit<BuildOptions, 'anchor' | 'newId'>,
    style: Partial<ComponentRecord> = {}
): ComponentRecord {
    const properties: Record<string, unknown> = {}
    if (feature.sourceFeatureId !== null) {
        properties.sourceFeatureId = feature.sourceFeatureId
    }
    if (
        feature.componentType === 'point' ||
        feature.componentType === 'circle'
    ) {
        properties.label = ''
    }
    if (feature.componentType === 'point') properties.resist = DEFAULT_RESIST
    return {
        id,
        componentType: feature.componentType,
        objectClass: 'geo',
        origin: 'geojson',
        datasetId,
        strokeType: null,
        fillType: null,
        children: {},
        x1: 0,
        x2: 0,
        y1: 0,
        y2: 0,
        width: 0,
        height: 0,
        fill: 'transparent',
        stroke: null,
        linewidth: null,
        textColor: null,
        ...styleFor(feature.componentType),
        ...style,
        ...geometryFields(geometry, properties),
        baseId,
        baseName: null,
        isDummy: null,
        createdAt: null,
        legendPresetId: null,
        updatedBy: userId,
    }
}

// geometryFields rounds only the x/y columns; the geometry keeps full
// precision, and the factories render from the geometry.
export function buildGeoJsonImport(
    features: readonly ImportFeature[],
    options: BuildOptions
): ParsedImport {
    const toSurface = makeLngLatToSurface(options.anchor)
    const unitsPerMeter = surfaceUnitsPerMeter(options.anchor)
    const components: ComponentStore = {}
    const metaSources = features.map((feature, position) => {
        const id = options.newId()
        const { style, rest } = splitStyle(
            feature.componentType,
            feature.properties
        )
        const styled = stylePatch(feature.componentType, style, unitsPerMeter)
        const record = buildRecord(
            feature,
            id,
            projectGeometry(feature.geometry, toSurface),
            options,
            styled.ok ? styled.patch : {}
        )
        components[id] = { ...record, position }
        return {
            objectId: id,
            objectType: feature.componentType,
            properties: rest,
        }
    })

    return {
        components,
        viewport: null,
        total: features.length,
        skipped: 0,
        legendPresets: [],
        classifications: [],
        mapAnchor: null,
        metaProperties: inferMetaProperties(metaSources, options.newId),
        assets: {},
        excludedImages: 0,
    }
}
