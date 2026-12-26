import { describe, it, expect } from 'vitest'
import {
    makeLngLatToSurface,
    surfaceUnitsPerMeter,
} from '../../baseTypes/mercator'
import { buildRecord, projectGeometry } from './buildGeoJsonImport'
import { diffGeoJson } from './diffGeoJson'
import { formatGeoJson, serializeBase } from './serializeGeoJson'
import type { DiffInput } from './diffGeoJson'
import type { ComponentRecord, ComponentStore } from '../../types/base'
import type { MetaProperty, MetaValue } from '../../types/metaProperty'

const anchor = { lngLat: [72.57, 23.02] as [number, number], zoom: 16 }
const toSurface = makeLngLatToSurface(anchor)
const opts = { baseId: 'b', datasetId: null, userId: 'u' }

const square = (lng: number, lat: number, s = 0.001): [number, number][] => [
    [lng, lat],
    [lng + s, lat],
    [lng + s, lat + s],
    [lng, lat + s],
    [lng, lat],
]

function record(
    id: string,
    type: 'point' | 'area' | 'route' | 'circle',
    geometry: Parameters<typeof projectGeometry>[0],
    extra: Partial<ComponentRecord> = {},
    position = 1
): ComponentRecord {
    return {
        ...buildRecord(
            { componentType: type, sourceFeatureId: null },
            id,
            projectGeometry(geometry, toSurface),
            opts,
            extra
        ),
        position,
    }
}

const density: MetaProperty = {
    id: 'prop-density',
    baseId: 'b',
    name: 'density',
    type: 'number',
    position: 0,
    createdBy: null,
}
const photo: MetaProperty = {
    ...density,
    id: 'prop-photo',
    name: 'photo',
    type: 'image',
    position: 1,
}

const value = (
    objectId: string,
    propertyId: string,
    v: unknown
): MetaValue => ({
    id: `v-${objectId}-${propertyId}`,
    baseId: 'b',
    propertyId,
    objectId,
    objectType: 'area',
    value: v,
    createdBy: null,
})

function world(): Omit<DiffInput, 'raw'> {
    const components: ComponentStore = {
        area: record(
            'area',
            'area',
            { type: 'Polygon', coordinates: [square(72.57, 23.02)] },
            {},
            1
        ),
        point: record(
            'point',
            'point',
            { type: 'Point', coordinates: [72.58, 23.03] },
            {},
            2
        ),
        route: record(
            'route',
            'route',
            {
                type: 'LineString',
                coordinates: [
                    [72.56, 23.01],
                    [72.565, 23.015],
                ],
            },
            {},
            3
        ),
        circle: record(
            'circle',
            'circle',
            { type: 'Point', coordinates: [72.59, 23.04] },
            {
                width: 2 * 250 * surfaceUnitsPerMeter(anchor),
                height: 2 * 250 * surfaceUnitsPerMeter(anchor),
            },
            4
        ),
        pencil: {
            ...record('pencil', 'route', {
                type: 'LineString',
                coordinates: [
                    [72.5, 23],
                    [72.51, 23],
                ],
            }),
            componentType: 'pencil',
        },
    }
    let n = 0
    return {
        components,
        anchor,
        metaProperties: [density, photo],
        metaValues: [
            value('area', 'prop-density', 812.5),
            value('area', 'prop-photo', { assetId: 'a1' }),
        ],
        baseId: 'b',
        userId: 'u',
        newId: () => `new-${++n}`,
    }
}

const serialized = (w: Omit<DiffInput, 'raw'>) =>
    JSON.parse(
        formatGeoJson(
            serializeBase({
                components: w.components,
                anchor: w.anchor,
                metaProperties: w.metaProperties,
                metaValues: w.metaValues,
            })
        )
    )

const featureOf = (fc: { features: { id: string }[] }, id: string) =>
    fc.features.find((f) => f.id === id) as {
        id?: string
        geometry: { coordinates: unknown }
        properties: Record<string, unknown>
    }

describe('serializeBase', () => {
    it('writes geo objects only, in position order, with meta and simplestyle properties', () => {
        const fc = serialized(world())
        expect(fc.type).toBe('FeatureCollection')
        expect(fc.features.map((f: { id: string }) => f.id)).toEqual([
            'area',
            'point',
            'route',
            'circle',
        ])

        const area = featureOf(fc, 'area')
        expect(area.properties).toMatchObject({
            density: 812.5,
            stroke: '#A32D2D',
            'stroke-width': 2,
        })
        expect(area.properties.photo).toBeUndefined()
        expect((area.geometry.coordinates as number[][][])[0]![0]).toEqual([
            72.57, 23.02,
        ])

        expect(featureOf(fc, 'point').properties).toEqual({
            'marker-color': '#FF5630',
        })
        expect(featureOf(fc, 'circle').properties.radius).toBe(250)
    })

    it('keeps each position on one line', () => {
        const text = formatGeoJson({ type: 'Point', coordinates: [72.5, 23.1] })
        expect(text).toBe(
            '{\n  "type": "Point",\n  "coordinates": [72.5, 23.1]\n}'
        )
    })
})

describe('diffGeoJson', () => {
    it('the serialized map applies back as no change at all', () => {
        const w = world()
        const result = diffGeoJson({ ...w, raw: serialized(w) })
        expect(result).toEqual({
            ok: true,
            change: {
                entries: [],
                added: 0,
                updated: 0,
                removed: 0,
                assignedIds: false,
            },
        })
    })

    it('moving a vertex updates the area in place, other objects untouched', () => {
        const w = world()
        const fc = serialized(w)
        const ring = featureOf(fc, 'area').geometry.coordinates as number[][][]
        ring[0]![1] = [72.5715, 23.0201]
        const result = diffGeoJson({ ...w, raw: fc })
        if (!result.ok) throw new Error(result.error)
        expect(result.change.entries).toHaveLength(1)
        const [entry] = result.change.entries as {
            action: string
            id: string
            bulkObj: Record<string, unknown>
        }[]
        expect(entry).toMatchObject({ action: 'UPDATE_BULK', id: 'area' })
        expect(Object.keys(entry!.bulkObj).sort()).toEqual(['metadata'])
        expect(result.change.assignedIds).toBe(false)
    })

    it('adding a vertex remounts the area under a new id, keeping its look', () => {
        const w = world()
        const fc = serialized(w)
        const ring = featureOf(fc, 'area').geometry.coordinates as number[][][]
        ring[0]!.splice(1, 0, [72.5705, 23.0195])
        const result = diffGeoJson({ ...w, raw: fc })
        if (!result.ok) throw new Error(result.error)
        const actions = result.change.entries.map(
            (e) => (e as { action: string }).action
        )
        expect(actions).toEqual(['DELETE', 'ADD', 'META'])
        const add = result.change.entries[1] as {
            componentInfo: ComponentRecord
        }
        expect(add.componentInfo.position).toBe(1)
        expect(add.componentInfo.stroke).toBe('#A32D2D')
        const ops = (
            result.change.entries[2] as {
                ops: { kind: string; next?: MetaValue }[]
            }
        ).ops
        expect(
            ops.map((o) => [o.kind, o.next?.propertyId, o.next?.objectId])
        ).toEqual([
            ['setValue', 'prop-density', add.componentInfo.id],
            ['setValue', 'prop-photo', add.componentInfo.id],
        ])
        expect(result.change.assignedIds).toBe(true)
    })

    it('a new feature without id is added, and new property names become properties', () => {
        const w = world()
        const fc = serialized(w)
        fc.features.push({
            type: 'Feature',
            geometry: { type: 'Polygon', coordinates: [square(72.6, 23.05)] },
            properties: { density: 120, district: 'Kutch', stroke: '#00ff00' },
        })
        const result = diffGeoJson({ ...w, raw: fc })
        if (!result.ok) throw new Error(result.error)
        const add = result.change.entries.find(
            (e) => (e as { action: string }).action === 'ADD'
        ) as {
            componentInfo: ComponentRecord
        }
        expect(add.componentInfo).toMatchObject({
            componentType: 'area',
            stroke: '#00ff00',
            origin: 'geojson',
            position: 5,
        })
        const ops = (
            result.change.entries.at(-1) as {
                ops: {
                    kind: string
                    property?: MetaProperty
                    next?: MetaValue
                }[]
            }
        ).ops
        expect(ops[0]).toMatchObject({
            kind: 'createProperty',
            property: { name: 'district', type: 'text' },
        })
        expect(
            ops.filter((o) => o.kind === 'setValue').map((o) => o.next?.value)
        ).toEqual([120, 'Kutch'])
        expect(result.change.added).toBe(1)
    })

    it('a feature taken out of the list deletes its object; pencil ink is never touched', () => {
        const w = world()
        const fc = serialized(w)
        fc.features = fc.features.filter(
            (f: { id: string }) => f.id !== 'route'
        )
        const result = diffGeoJson({ ...w, raw: fc })
        if (!result.ok) throw new Error(result.error)
        expect(result.change.entries).toEqual([
            { action: 'DELETE', id: 'route', prevState: w.components.route },
        ])
    })

    it('an empty collection deletes every geo object', () => {
        const w = world()
        const result = diffGeoJson({
            ...w,
            raw: { type: 'FeatureCollection', features: [] },
        })
        if (!result.ok) throw new Error(result.error)
        expect(result.change.removed).toBe(4)
    })

    it('style keys restyle; meta keys set and remove values', () => {
        const w = world()
        const fc = serialized(w)
        featureOf(fc, 'point').properties['marker-color'] = '#123456'
        const area = featureOf(fc, 'area')
        delete area.properties.density
        const result = diffGeoJson({ ...w, raw: fc })
        if (!result.ok) throw new Error(result.error)
        expect(result.change.entries[0]).toMatchObject({
            action: 'UPDATE_BULK',
            id: 'point',
            prevProps: { fill: '#FF5630' },
            bulkObj: { fill: '#123456' },
        })
        const ops = (
            result.change.entries.at(-1) as {
                ops: { kind: string; value?: MetaValue }[]
            }
        ).ops
        expect(ops).toEqual([{ kind: 'removeValue', value: w.metaValues[0] }])
    })

    it('changing radius resizes the circle; adding radius to a point makes it a circle', () => {
        const w = world()
        const fc = serialized(w)
        featureOf(fc, 'circle').properties.radius = 500
        featureOf(fc, 'point').properties.radius = 100
        const result = diffGeoJson({ ...w, raw: fc })
        if (!result.ok) throw new Error(result.error)
        const upm = surfaceUnitsPerMeter(anchor)
        const resize = result.change.entries.find(
            (e) => (e as { id?: string }).id === 'circle'
        ) as {
            bulkObj: Record<string, number>
        }
        expect(resize.bulkObj.width).toBeCloseTo(1000 * upm)
        const added = result.change.entries.find(
            (e) => (e as { action: string }).action === 'ADD'
        ) as {
            componentInfo: ComponentRecord
        }
        expect(added.componentInfo.componentType).toBe('circle')
        expect(added.componentInfo.width).toBeCloseTo(200 * upm)
        expect(added.componentInfo.legendPresetId).toBeNull()
    })

    it('refuses the whole change on a bad value, with the feature number', () => {
        const w = world()
        const fc = serialized(w)
        featureOf(fc, 'area').properties.density = 'lots'
        expect(diffGeoJson({ ...w, raw: fc })).toEqual({
            ok: false,
            error: 'Feature 1: "density": Enter a number.',
        })
        const fc2 = serialized(w)
        featureOf(fc2, 'route').properties.stroke = 42
        expect(diffGeoJson({ ...w, raw: fc2 })).toMatchObject({
            ok: false,
            error: /Feature 3: "stroke" must be a colour/,
        })
        const fc3 = serialized(w)
        featureOf(fc3, 'area').properties.photo = 'x.png'
        expect(diffGeoJson({ ...w, raw: fc3 })).toMatchObject({
            ok: false,
            error: /holds images/,
        })
    })

    it('refuses features without a usable geometry instead of deleting their objects', () => {
        const w = world()
        const fc = serialized(w)
        featureOf(fc, 'route').geometry = null as never
        expect(diffGeoJson({ ...w, raw: fc })).toMatchObject({
            ok: false,
            error: /1 feature has a missing or invalid geometry/,
        })
    })

    it('a repeated id is treated as a new feature', () => {
        const w = world()
        const fc = serialized(w)
        fc.features.push(JSON.parse(JSON.stringify(featureOf(fc, 'point'))))
        const result = diffGeoJson({ ...w, raw: fc })
        if (!result.ok) throw new Error(result.error)
        expect(result.change.added).toBe(1)
        expect(result.change.assignedIds).toBe(true)
    })
})
