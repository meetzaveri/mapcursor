import { makeLngLatToSurface } from '../../baseTypes/mercator'
import {
    DEFAULT_RESIST,
    ELEMENT_DEFAULTS,
    POINT_COLOR,
    POINT_RADIUS,
} from '../../constants/misc'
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
    datasetId: string
    userId: string | null
    newId: () => string
}

function projectGeometry(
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
            return { type: 'LineString', coordinates: geometry.coordinates.map(p) }
        case 'Polygon':
            return { type: 'Polygon', coordinates: rings(geometry.coordinates) }
        case 'MultiLineString':
            return { type: 'MultiLineString', coordinates: rings(geometry.coordinates) }
        case 'MultiPolygon':
            return {
                type: 'MultiPolygon',
                coordinates: geometry.coordinates.map(rings),
            }
    }
}

function styleFor(type: ImportFeature['componentType']): Partial<ComponentRecord> {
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

function buildRecord(
    feature: ImportFeature,
    id: string,
    geometry: SurfaceGeometry,
    { baseId, datasetId, userId }: BuildOptions
): ComponentRecord {
    const properties: Record<string, unknown> = {
        sourceFeatureId: feature.sourceFeatureId,
    }
    if (feature.componentType === 'point') {
        properties.label = ''
        properties.resist = DEFAULT_RESIST
    }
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
        ...styleFor(feature.componentType),
        ...geometryFields(geometry, properties),
        baseId,
        baseName: null,
        isDummy: null,
        createdAt: null,
        textColor: null,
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
    const components: ComponentStore = {}
    const metaSources = features.map((feature, position) => {
        const id = options.newId()
        const record = buildRecord(
            feature,
            id,
            projectGeometry(feature.geometry, toSurface),
            options
        )
        components[id] = { ...record, position }
        return {
            objectId: id,
            objectType: feature.componentType,
            properties: feature.properties,
        }
    })

    return {
        components,
        viewport: null,
        total: features.length,
        skipped: 0,
        legendPresets: [],
        mapAnchor: null,
        metaProperties: inferMetaProperties(metaSources, options.newId),
        assets: {},
        excludedImages: 0,
    }
}
