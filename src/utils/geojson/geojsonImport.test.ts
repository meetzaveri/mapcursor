import { describe, it, expect } from 'vitest'
import { GeoJsonImportError, isGeoJson, parseGeoJson } from './parseGeoJson'
import { inferMetaProperties } from './inferMetaProperties'
import { buildGeoJsonImport } from './buildGeoJsonImport'
import { lngLatToSurface } from '../../baseTypes/mercator'
import { geometryRings, readGeometry } from '../geometry'

const ring = (lng: number, lat: number, s: number): number[][] => [
    [lng, lat],
    [lng + s, lat],
    [lng + s, lat + s],
    [lng, lat + s],
    [lng, lat],
]

const feature = (geometry: unknown, properties: unknown = {}, id?: unknown) => ({
    type: 'Feature',
    ...(id !== undefined && { id }),
    properties,
    geometry,
})

const collection = (...features: unknown[]) => ({
    type: 'FeatureCollection',
    features,
})

let counter = 0
const newId = (): string => `id-${++counter}`

describe('isGeoJson', () => {
    it('recognises collections, features and bare geometry', () => {
        expect(isGeoJson(collection())).toBe(true)
        expect(isGeoJson(feature(null))).toBe(true)
        expect(isGeoJson({ type: 'Point', coordinates: [0, 0] })).toBe(true)
    })

    it('does not mistake a mapcursor canvas file for GeoJSON', () => {
        expect(isGeoJson({ components: {}, formatVersion: '2.1' })).toBe(false)
        expect(isGeoJson([])).toBe(false)
        expect(isGeoJson(null)).toBe(false)
    })
})

describe('parseGeoJson', () => {
    it('maps geometry types to point, route and area', () => {
        const { features } = parseGeoJson(
            collection(
                feature({ type: 'Point', coordinates: [72.5, 23.0] }),
                feature({ type: 'LineString', coordinates: [[72, 23], [72.1, 23.1]] }),
                feature({ type: 'Polygon', coordinates: [ring(72, 23, 0.1)] })
            )
        )
        expect(features.map((f) => f.componentType)).toEqual(['point', 'route', 'area'])
    })

    it('keeps a multi-polygon as ONE area, and unwraps single-part multis', () => {
        const { features } = parseGeoJson(
            collection(
                feature({
                    type: 'MultiPolygon',
                    coordinates: [[ring(69, 22, 0.5)], [ring(69.8, 22.2, 0.05)]],
                }),
                feature({ type: 'MultiPolygon', coordinates: [[ring(70, 22, 1)]] }),
                feature({ type: 'MultiLineString', coordinates: [[[0, 0], [1, 1]]] })
            )
        )
        expect(features).toHaveLength(3)
        expect(features[0]?.geometry.type).toBe('MultiPolygon')
        expect(features[1]?.geometry.type).toBe('Polygon')
        expect(features[2]?.geometry.type).toBe('LineString')
    })

    it('splits a multi-point into points that share the feature id', () => {
        const { features } = parseGeoJson(
            feature({ type: 'MultiPoint', coordinates: [[1, 1], [2, 2]] }, {}, 'h7')
        )
        expect(features.map((f) => [f.componentType, f.sourceFeatureId])).toEqual([
            ['point', 'h7'],
            ['point', 'h7'],
        ])
    })

    it('explodes geometry collections', () => {
        const { features } = parseGeoJson(
            feature({
                type: 'GeometryCollection',
                geometries: [
                    { type: 'Point', coordinates: [1, 1] },
                    { type: 'LineString', coordinates: [[0, 0], [1, 1]] },
                ],
            })
        )
        expect(features.map((f) => f.componentType)).toEqual(['point', 'route'])
    })

    it('uses the feature id, else its index, as sourceFeatureId', () => {
        const { features } = parseGeoJson(
            collection(
                feature({ type: 'Point', coordinates: [0, 0] }, {}, 42),
                feature({ type: 'Point', coordinates: [0, 0] })
            )
        )
        expect(features.map((f) => f.sourceFeatureId)).toEqual(['42', '1'])
    })

    it('drops altitude, closes open rings, drops bad holes', () => {
        const open = ring(0, 0, 1).slice(0, -1)
        const { features } = parseGeoJson(
            feature({
                type: 'Polygon',
                coordinates: [open.map(([x, y]) => [x, y, 120]), [[0.2, 0.2], [0.3, 0.3]]],
            })
        )
        const g = features[0]!.geometry
        expect(g.type).toBe('Polygon')
        if (g.type !== 'Polygon') return
        expect(g.coordinates).toHaveLength(1)
        expect(g.coordinates[0]).toHaveLength(5)
        expect(g.coordinates[0]?.[0]).toEqual([0, 0])
    })

    it('counts what it skips and why', () => {
        const result = parseGeoJson(
            collection(
                feature({ type: 'Point', coordinates: [1, 1] }),
                feature(null),
                feature({ type: 'Circle', coordinates: [1, 1] }),
                feature({ type: 'LineString', coordinates: [[1, 1]] }),
                feature({ type: 'Point', coordinates: [500000, 2500000] })
            )
        )
        expect(result.total).toBe(5)
        expect(result.features).toHaveLength(1)
        expect(result.skipped).toEqual({
            noGeometry: 1,
            unsupported: 1,
            invalid: 1,
            outOfRange: 1,
        })
    })

    it('computes the lng/lat bounds of everything imported', () => {
        const { bounds } = parseGeoJson(
            collection(
                feature({ type: 'Point', coordinates: [68.1, 20.1] }),
                feature({ type: 'Polygon', coordinates: [ring(72, 23, 2)] })
            )
        )
        expect(bounds).toEqual({ west: 68.1, south: 20.1, east: 74, north: 25 })
    })

    it('explains projected coordinates instead of importing nothing', () => {
        expect(() =>
            parseGeoJson(
                collection(feature({ type: 'Point', coordinates: [500000, 2500000] }))
            )
        ).toThrow(/WGS 84/)
        expect(() =>
            parseGeoJson({
                ...collection(feature({ type: 'Point', coordinates: [1, 1] })),
                crs: { type: 'name', properties: { name: 'EPSG:32643' } },
            })
        ).toThrow(GeoJsonImportError)
    })

    it('accepts the legacy CRS84 / EPSG:4326 crs member', () => {
        const ok = parseGeoJson({
            ...collection(feature({ type: 'Point', coordinates: [1, 1] })),
            crs: {
                type: 'name',
                properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' },
            },
        })
        expect(ok.features).toHaveLength(1)
    })

    it('refuses a file with nothing drawable', () => {
        expect(() => parseGeoJson(collection(feature(null)))).toThrow(
            /no shapes/
        )
    })
})

describe('inferMetaProperties', () => {
    const objects = [
        {
            objectId: 'a',
            objectType: 'area' as const,
            properties: {
                district: 'Kutch',
                density: 46,
                tags: ['coast'],
                note: null,
                Name: 'x',
            },
        },
        {
            objectId: 'b',
            objectType: 'area' as const,
            properties: { district: 'Ahmedabad', density: 890.5, flag: true, name: 'y' },
        },
    ]

    it('numbers become Number, everything else Text', () => {
        const set = inferMetaProperties(objects, newId)
        const typeOf = (name: string) =>
            set.properties.find((p) => p.name === name)?.type
        expect(typeOf('density')).toBe('number')
        expect(typeOf('district')).toBe('text')
        expect(typeOf('flag')).toBe('text')
        expect(typeOf('tags')).toBe('text')
    })

    it('stores values in their type: decimals kept, objects as JSON text', () => {
        const set = inferMetaProperties(objects, newId)
        const valueOf = (objectId: string, name: string) => {
            const prop = set.properties.find((p) => p.name === name)
            return set.values.find(
                (v) => v.objectId === objectId && v.propertyId === prop?.id
            )?.value
        }
        expect(valueOf('b', 'density')).toBe(890.5)
        expect(valueOf('a', 'tags')).toBe('["coast"]')
        expect(valueOf('b', 'flag')).toBe('true')
    })

    it('skips nulls, and a key with only nulls makes no property', () => {
        const set = inferMetaProperties(objects, newId)
        expect(set.properties.find((p) => p.name === 'note')).toBeUndefined()
    })

    it('renames keys that differ only by case', () => {
        const names = inferMetaProperties(objects, newId).properties.map((p) => p.name)
        expect(names).toContain('Name')
        expect(names).toContain('name (2)')
    })

    it('a mixed key is Text, and its numbers are stored as text', () => {
        const set = inferMetaProperties(
            [
                { objectId: 'a', objectType: 'point', properties: { code: 7 } },
                { objectId: 'b', objectType: 'point', properties: { code: 'N/A' } },
            ],
            newId
        )
        expect(set.properties[0]?.type).toBe('text')
        expect(set.values.map((v) => v.value)).toEqual(['7', 'N/A'])
    })
})

describe('buildGeoJsonImport', () => {
    const anchor = { lngLat: [72.57, 23.02] as [number, number], zoom: 12 }
    const options = { anchor, baseId: 'base-1', datasetId: 'ds-1', userId: null, newId }

    it('builds imported records with source, dataset and feature id', () => {
        const { features } = parseGeoJson(
            feature({ type: 'Polygon', coordinates: [ring(72.5, 23, 0.1)] }, { density: 812 }, 'GJ-01')
        )
        const parsed = buildGeoJsonImport(features, options)
        const [record] = Object.values(parsed.components)
        expect(record?.componentType).toBe('area')
        expect(record?.origin).toBe('geojson')
        expect(record?.datasetId).toBe('ds-1')
        expect(record?.metadata?.properties.sourceFeatureId).toBe('GJ-01')
        expect(record?.metadata?.properties.density).toBeUndefined()
    })

    it('projects through the anchor and keeps full precision', () => {
        const { features } = parseGeoJson(feature({ type: 'Point', coordinates: [72.6, 23.05] }))
        const [record] = Object.values(buildGeoJsonImport(features, options).components)
        const expected = lngLatToSurface([72.6, 23.05], anchor)
        const g = readGeometry(record)
        expect(g?.type).toBe('Point')
        if (g?.type !== 'Point') return
        expect(g.coordinates[0]).toBeCloseTo(expected.x, 9)
        expect(g.coordinates[1]).toBeCloseTo(expected.y, 9)
        expect(Number.isInteger(g.coordinates[0])).toBe(false)
    })

    it('keeps multi-polygon parts and holes through projection', () => {
        const { features } = parseGeoJson(
            feature({
                type: 'MultiPolygon',
                coordinates: [[ring(72, 23, 1), ring(72.2, 23.2, 0.2)], [ring(74, 23, 0.1)]],
            })
        )
        const [record] = Object.values(buildGeoJsonImport(features, options).components)
        expect(readGeometry(record)?.type).toBe('MultiPolygon')
        expect(geometryRings(readGeometry(record))).toHaveLength(3)
    })

    it('puts GeoJSON properties in meta values pointing at the records', () => {
        const { features } = parseGeoJson(
            collection(
                feature({ type: 'Point', coordinates: [72.6, 23] }, { name: 'A', pop: 10 }),
                feature({ type: 'Point', coordinates: [72.7, 23] }, { name: 'B', pop: 20.5 })
            )
        )
        const parsed = buildGeoJsonImport(features, options)
        const ids = Object.keys(parsed.components)
        expect(parsed.metaProperties.properties.map((p) => [p.name, p.type])).toEqual([
            ['name', 'text'],
            ['pop', 'number'],
        ])
        expect(parsed.metaProperties.values).toHaveLength(4)
        parsed.metaProperties.values.forEach((v) => {
            expect(ids).toContain(v.objectId)
            expect(v.objectType).toBe('point')
        })
    })
})
