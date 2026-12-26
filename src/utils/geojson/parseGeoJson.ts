import type { SurfaceGeometry, SurfacePosition } from '../../types/base'
import type { LngLatBounds } from '../placeOutline'

export type ImportedObjectType = 'point' | 'route' | 'area'

// Same shape as SurfaceGeometry, but positions are [lng, lat].
export type LngLatGeometry = SurfaceGeometry

export interface ImportFeature {
    componentType: ImportedObjectType
    geometry: LngLatGeometry
    properties: Record<string, unknown>
    sourceFeatureId: string
    explicitId: string | null
    featureIndex: number
}

export type SkipReason = 'noGeometry' | 'unsupported' | 'invalid' | 'outOfRange'

export interface GeoJsonParseResult {
    features: ImportFeature[]
    total: number
    skipped: Record<SkipReason, number>
    bounds: LngLatBounds | null
}

const GEOMETRY_TYPES = new Set([
    'Point',
    'MultiPoint',
    'LineString',
    'MultiLineString',
    'Polygon',
    'MultiPolygon',
    'GeometryCollection',
])

export class GeoJsonImportError extends Error {}

export function isGeoJson(raw: unknown): boolean {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
    const type = (raw as { type?: unknown }).type
    return (
        type === 'FeatureCollection' ||
        type === 'Feature' ||
        (typeof type === 'string' && GEOMETRY_TYPES.has(type))
    )
}

class OutOfRange extends Error {}

function toPosition(raw: unknown): SurfacePosition | null {
    if (!Array.isArray(raw) || raw.length < 2) return null
    const lng = raw[0]
    const lat = raw[1]
    if (typeof lng !== 'number' || typeof lat !== 'number') return null
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
    if (Math.abs(lng) > 180 || Math.abs(lat) > 90) throw new OutOfRange()
    return [lng, lat]
}

function toLine(raw: unknown): SurfacePosition[] | null {
    if (!Array.isArray(raw)) return null
    const line: SurfacePosition[] = []
    for (const item of raw) {
        const pos = toPosition(item)
        if (!pos) return null
        line.push(pos)
    }
    return line.length >= 2 ? line : null
}

function toRing(raw: unknown): SurfacePosition[] | null {
    const ring = toLine(raw)
    if (!ring || ring.length < 3) return null
    const first = ring[0]!
    const last = ring[ring.length - 1]!
    if (first[0] !== last[0] || first[1] !== last[1]) ring.push([...first])
    return ring.length >= 4 ? ring : null
}

// An invalid hole is dropped; an invalid outer ring drops the polygon.
function toPolygon(raw: unknown): SurfacePosition[][] | null {
    if (!Array.isArray(raw) || raw.length === 0) return null
    const outer = toRing(raw[0])
    if (!outer) return null
    const holes = raw
        .slice(1)
        .map(toRing)
        .filter((r): r is SurfacePosition[] => r !== null)
    return [outer, ...holes]
}

function collect<T>(raw: unknown, fn: (item: unknown) => T | null): T[] {
    if (!Array.isArray(raw)) return []
    return raw.map(fn).filter((item): item is T => item !== null)
}

interface Converted {
    componentType: ImportedObjectType
    geometry: LngLatGeometry
}

function convertGeometry(type: unknown, coordinates: unknown): Converted[] | null {
    switch (type) {
        case 'Point': {
            const pos = toPosition(coordinates)
            return pos
                ? [{ componentType: 'point', geometry: { type: 'Point', coordinates: pos } }]
                : null
        }
        case 'MultiPoint': {
            const points = collect(coordinates, toPosition)
            return points.length > 0
                ? points.map((pos) => ({
                      componentType: 'point',
                      geometry: { type: 'Point', coordinates: pos },
                  }))
                : null
        }
        case 'LineString': {
            const line = toLine(coordinates)
            return line
                ? [{ componentType: 'route', geometry: { type: 'LineString', coordinates: line } }]
                : null
        }
        case 'MultiLineString': {
            const lines = collect(coordinates, toLine)
            if (lines.length === 0) return null
            const geometry: LngLatGeometry =
                lines.length === 1
                    ? { type: 'LineString', coordinates: lines[0]! }
                    : { type: 'MultiLineString', coordinates: lines }
            return [{ componentType: 'route', geometry }]
        }
        case 'Polygon': {
            const polygon = toPolygon(coordinates)
            return polygon
                ? [{ componentType: 'area', geometry: { type: 'Polygon', coordinates: polygon } }]
                : null
        }
        case 'MultiPolygon': {
            const polygons = collect(coordinates, toPolygon)
            if (polygons.length === 0) return null
            const geometry: LngLatGeometry =
                polygons.length === 1
                    ? { type: 'Polygon', coordinates: polygons[0]! }
                    : { type: 'MultiPolygon', coordinates: polygons }
            return [{ componentType: 'area', geometry }]
        }
        default:
            return null
    }
}

interface RawFeature {
    geometry: unknown
    properties: Record<string, unknown>
    sourceFeatureId: string
    explicitId: string | null
    featureIndex: number
}

function rawFeatures(raw: Record<string, unknown>): RawFeature[] {
    const asFeature = (f: unknown, i: number): RawFeature => {
        const feature = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>
        const props = feature.properties
        const id = feature.id
        return {
            explicitId: typeof id === 'string' || typeof id === 'number' ? String(id) : null,
            featureIndex: i,
            geometry: feature.geometry,
            properties:
                props && typeof props === 'object' && !Array.isArray(props)
                    ? (props as Record<string, unknown>)
                    : {},
            sourceFeatureId:
                typeof id === 'string' || typeof id === 'number'
                    ? String(id)
                    : String(i),
        }
    }
    if (raw.type === 'FeatureCollection') {
        if (!Array.isArray(raw.features)) {
            throw new GeoJsonImportError('This FeatureCollection has no "features" list.')
        }
        return raw.features.map(asFeature)
    }
    if (raw.type === 'Feature') return [asFeature(raw, 0)]
    return [
        { geometry: raw, properties: {}, sourceFeatureId: '0', explicitId: null, featureIndex: 0 },
    ]
}

function rejectProjectedCrs(raw: Record<string, unknown>): void {
    const crs = raw.crs as { properties?: { name?: unknown } } | undefined
    const name = crs?.properties?.name
    if (typeof name !== 'string') return
    if (/CRS84|EPSG:+4326/i.test(name)) return
    throw new GeoJsonImportError(
        `This file uses the coordinate system ${name}. mapcursor reads longitude/latitude (WGS 84, EPSG:4326). Re-export the file in that coordinate system and try again.`
    )
}

function extendBounds(bounds: LngLatBounds | null, geometry: LngLatGeometry): LngLatBounds {
    const b = bounds ?? { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity }
    const visit = (value: unknown): void => {
        if (!Array.isArray(value)) return
        if (typeof value[0] === 'number') {
            const [lng, lat] = value as SurfacePosition
            b.west = Math.min(b.west, lng)
            b.east = Math.max(b.east, lng)
            b.south = Math.min(b.south, lat)
            b.north = Math.max(b.north, lat)
            return
        }
        value.forEach(visit)
    }
    visit(geometry.coordinates)
    return b
}

export function parseGeoJson(
    raw: unknown,
    { allowEmpty = false }: { allowEmpty?: boolean } = {}
): GeoJsonParseResult {
    if (!isGeoJson(raw)) throw new GeoJsonImportError('This is not a GeoJSON file.')
    const root = raw as Record<string, unknown>
    rejectProjectedCrs(root)

    const skipped: Record<SkipReason, number> = {
        noGeometry: 0,
        unsupported: 0,
        invalid: 0,
        outOfRange: 0,
    }
    const features: ImportFeature[] = []
    let bounds: LngLatBounds | null = null
    const sources = rawFeatures(root)

    const take = (geometry: unknown, source: RawFeature): void => {
        if (!geometry || typeof geometry !== 'object') {
            skipped.noGeometry++
            return
        }
        const g = geometry as { type?: unknown; coordinates?: unknown; geometries?: unknown }
        if (g.type === 'GeometryCollection') {
            if (!Array.isArray(g.geometries) || g.geometries.length === 0) {
                skipped.noGeometry++
                return
            }
            g.geometries.forEach((child) => take(child, source))
            return
        }
        if (typeof g.type !== 'string' || !GEOMETRY_TYPES.has(g.type)) {
            skipped.unsupported++
            return
        }
        let converted: Converted[] | null
        try {
            converted = convertGeometry(g.type, g.coordinates)
        } catch (e) {
            if (!(e instanceof OutOfRange)) throw e
            skipped.outOfRange++
            return
        }
        if (!converted) {
            skipped.invalid++
            return
        }
        converted.forEach(({ componentType, geometry: lngLat }) => {
            features.push({
                componentType,
                geometry: lngLat,
                properties: source.properties,
                sourceFeatureId: source.sourceFeatureId,
                explicitId: source.explicitId,
                featureIndex: source.featureIndex,
            })
            bounds = extendBounds(bounds, lngLat)
        })
    }

    sources.forEach((source) => take(source.geometry, source))

    if (features.length === 0 && skipped.outOfRange > 0) {
        throw new GeoJsonImportError(
            "The coordinates in this file aren't longitude/latitude, so it was probably exported in a projected coordinate system. Re-export it as WGS 84 (EPSG:4326) and try again."
        )
    }
    if (features.length === 0 && !allowEmpty) {
        throw new GeoJsonImportError('This GeoJSON has no shapes mapcursor can draw.')
    }
    return { features, total: sources.length, skipped, bounds }
}
