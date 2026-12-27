import { surfaceToLngLat, surfaceUnitsPerMeter } from '../../baseTypes/mercator'
import { readGeometry } from '../geometry'
import { EDITOR_OBJECT_TYPES, styleProperties } from './simplestyle'
import type { MapAnchor } from '../../baseTypes/types'
import type {
    ComponentRecord,
    ComponentStore,
    SurfaceGeometry,
    SurfacePosition,
} from '../../types/base'
import type { MetaProperty, MetaValue } from '../../types/metaProperty'

export const COORD_DECIMALS = 7

export interface GeoJsonFeatureOut {
    type: 'Feature'
    id: string
    geometry: { type: string; coordinates: unknown }
    properties: Record<string, unknown>
}

export interface FeatureCollectionOut {
    type: 'FeatureCollection'
    features: GeoJsonFeatureOut[]
}

export interface SerializeInput {
    components: ComponentStore
    anchor: MapAnchor
    metaProperties: readonly MetaProperty[]
    metaValues: readonly MetaValue[]
}

const f = 10 ** COORD_DECIMALS
export const roundCoord = (n: number): number => Math.round(n * f) / f

export function toLngLatGeometry(
    geometry: SurfaceGeometry,
    anchor: MapAnchor
): { type: string; coordinates: unknown } {
    const p = ([x, y]: SurfacePosition): SurfacePosition => {
        const [lng, lat] = surfaceToLngLat({ x, y }, anchor)
        return [roundCoord(lng), roundCoord(lat)]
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

export function isEditorObject(record: ComponentRecord | undefined): boolean {
    return (
        !!record &&
        EDITOR_OBJECT_TYPES.has(record.componentType) &&
        !!readGeometry(record)
    )
}

export function metaPropertiesOf(
    objectId: string,
    propertiesById: ReadonlyMap<string, MetaProperty>,
    valuesByObject: ReadonlyMap<string, readonly MetaValue[]>
): Record<string, unknown> {
    const out: Record<string, unknown> = {}
    const values = [...(valuesByObject.get(objectId) ?? [])]
        .map((v) => ({ v, p: propertiesById.get(v.propertyId) }))
        .filter(
            (x): x is { v: MetaValue; p: MetaProperty } =>
                !!x.p && x.p.type !== 'image'
        )
        .sort((a, b) => a.p.position - b.p.position)
    values.forEach(({ v, p }) => {
        out[p.name] = v.value
    })
    return out
}

export function groupValuesByObject(
    values: readonly MetaValue[]
): Map<string, MetaValue[]> {
    const out = new Map<string, MetaValue[]>()
    values.forEach((v) => {
        const list = out.get(v.objectId)
        if (list) list.push(v)
        else out.set(v.objectId, [v])
    })
    return out
}

export function serializeRecord(
    record: ComponentRecord,
    input: Omit<SerializeInput, 'components'>,
    lookups: {
        propertiesById: ReadonlyMap<string, MetaProperty>
        valuesByObject: ReadonlyMap<string, readonly MetaValue[]>
    }
): GeoJsonFeatureOut | null {
    const geometry = readGeometry(record)
    if (!geometry) return null
    return {
        type: 'Feature',
        id: record.id,
        geometry: toLngLatGeometry(geometry, input.anchor),
        properties: {
            ...metaPropertiesOf(
                record.id,
                lookups.propertiesById,
                lookups.valuesByObject
            ),
            ...styleProperties(record, surfaceUnitsPerMeter(input.anchor)),
        },
    }
}

export function serializeBase(input: SerializeInput): FeatureCollectionOut {
    const lookups = {
        propertiesById: new Map(input.metaProperties.map((p) => [p.id, p])),
        valuesByObject: groupValuesByObject(input.metaValues),
    }
    const features = Object.values(input.components)
        .filter(isEditorObject)
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((r) => serializeRecord(r, input, lookups))
        .filter((x): x is GeoJsonFeatureOut => x !== null)
    return { type: 'FeatureCollection', features }
}

const isPosition = (v: unknown): boolean =>
    Array.isArray(v) &&
    v.length >= 2 &&
    v.length <= 3 &&
    v.every((n) => typeof n === 'number')

// Two-space JSON, except that a position stays on one line: a polygon
// with a thousand vertices is a thousand lines, not three thousand.
export function formatGeoJson(value: unknown, indent = ''): string {
    if (isPosition(value)) return JSON.stringify(value).replace(/,/g, ', ')
    const inner = `${indent}  `
    if (Array.isArray(value)) {
        if (value.length === 0) return '[]'
        return `[\n${value.map((v) => inner + formatGeoJson(v, inner)).join(',\n')}\n${indent}]`
    }
    if (value && typeof value === 'object') {
        const entries = Object.entries(value).filter(([, v]) => v !== undefined)
        if (entries.length === 0) return '{}'
        return `{\n${entries
            .map(
                ([k, v]) =>
                    `${inner}${JSON.stringify(k)}: ${formatGeoJson(v, inner)}`
            )
            .join(',\n')}\n${indent}}`
    }
    return JSON.stringify(value) ?? 'null'
}

// Key-order independent, so a feature whose text was only reformatted
// compares equal to its canonical form.
export function stableStringify(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
    if (value && typeof value === 'object') {
        return `{${Object.keys(value)
            .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
            .sort()
            .map(
                (k) =>
                    `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`
            )
            .join(',')}}`
    }
    return JSON.stringify(value) ?? 'null'
}
