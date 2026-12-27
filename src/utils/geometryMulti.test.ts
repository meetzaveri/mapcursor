import { describe, it, expect } from 'vitest'
import {
    geometryCenter,
    geometryOrigin,
    geometryPositions,
    geometryRings,
    isGeometry,
    isMultiRing,
    readGeometry,
    replacePositions,
    scaleGeometry,
    translateGeometry,
} from './geometry'
import { areaHatchStep } from './areaFill'
import {
    moveAnchor,
    positionAnchors,
    ringAnchors,
} from '../factory/ringPath'
import type { SurfaceGeometry, SurfacePosition } from '../types/base'

const square = (x: number, y: number, s: number): SurfacePosition[] => [
    [x, y],
    [x + s, y],
    [x + s, y + s],
    [x, y + s],
    [x, y],
]

const holed: SurfaceGeometry = {
    type: 'Polygon',
    coordinates: [square(0, 0, 100), square(25, 25, 50)],
}

const islands: SurfaceGeometry = {
    type: 'MultiPolygon',
    coordinates: [[square(0.5, 0.5, 100)], [square(200.25, 0, 10)]],
}

const branches: SurfaceGeometry = {
    type: 'MultiLineString',
    coordinates: [
        [
            [0, 0],
            [10, 0],
        ],
        [
            [10, 0],
            [10, 10],
            [20, 10],
        ],
    ],
}

const src = (geometry: SurfaceGeometry, origin?: string) => ({
    metadata: { geometry, properties: {} },
    origin,
})

describe('isGeometry: multi-part types', () => {
    it('accepts MultiLineString and MultiPolygon', () => {
        expect(isGeometry(branches)).toBe(true)
        expect(isGeometry(islands)).toBe(true)
        expect(isGeometry(holed)).toBe(true)
    })

    it('rejects empty and malformed multi-part geometry', () => {
        expect(isGeometry({ type: 'MultiPolygon', coordinates: [] })).toBe(false)
        expect(isGeometry({ type: 'MultiPolygon', coordinates: [[]] })).toBe(false)
        expect(isGeometry({ type: 'MultiLineString', coordinates: [] })).toBe(false)
        expect(
            isGeometry({ type: 'MultiLineString', coordinates: [[[0, 'x']]] })
        ).toBe(false)
        expect(isGeometry({ type: 'GeometryCollection', geometries: [] })).toBe(
            false
        )
    })
})

describe('geometryRings', () => {
    it('opens every polygon ring, holes included', () => {
        const rings = geometryRings(holed)
        expect(rings).toHaveLength(2)
        expect(rings[0]).toHaveLength(4)
        expect(rings[1]).toHaveLength(4)
    })

    it('flattens multi-polygon parts in order', () => {
        const rings = geometryRings(islands)
        expect(rings).toHaveLength(2)
        expect(rings[1]?.[0]).toEqual([200.25, 0])
    })

    it('keeps lines as they are', () => {
        expect(geometryRings(branches)).toEqual(branches.coordinates)
    })

    it('marks holes, islands and branches as multi-ring, plain shapes not', () => {
        expect(isMultiRing(holed)).toBe(true)
        expect(isMultiRing(islands)).toBe(true)
        expect(isMultiRing(branches)).toBe(true)
        expect(
            isMultiRing({ type: 'Polygon', coordinates: [square(0, 0, 1)] })
        ).toBe(false)
        expect(
            isMultiRing({
                type: 'MultiPolygon',
                coordinates: [[square(0, 0, 1)]],
            })
        ).toBe(false)
    })
})

describe('positions, origin and center of multi-part geometry', () => {
    it('a Polygon still yields only its outer ring as the vertex list', () => {
        expect(geometryPositions(holed)).toHaveLength(4)
    })

    it('multi-part geometry flattens every part', () => {
        expect(geometryPositions(islands)).toHaveLength(8)
        expect(geometryPositions(branches)).toHaveLength(5)
    })

    it('origin is the first position of the first part', () => {
        expect(geometryOrigin(src(islands))).toEqual({ x: 0.5, y: 0.5 })
        expect(geometryOrigin(src(branches))).toEqual({ x: 0, y: 0 })
    })

    it('center spans every part', () => {
        expect(geometryCenter(src(islands))).toEqual({ x: 105.375, y: 50.25 })
    })
})

describe('transforms keep the multi-part structure', () => {
    it('translate moves every ring of every part', () => {
        const moved = translateGeometry(src(islands, 'geojson'), 10, 0)
        const g = readGeometry(moved ?? undefined)
        expect(g?.type).toBe('MultiPolygon')
        expect(geometryRings(g)[1]?.[0]).toEqual([210.25, 0])
    })

    it('scale keeps holes', () => {
        const scaled = scaleGeometry(src(holed), 2, { x: 0, y: 0 })
        const g = readGeometry(scaled ?? undefined)
        expect(g?.type).toBe('Polygon')
        expect(geometryRings(g)[1]?.[0]).toEqual([50, 50])
    })

    it('drawn geometry is rounded on translate, imported is not', () => {
        const line: SurfaceGeometry = {
            type: 'LineString',
            coordinates: [
                [0.4, 0.6],
                [1.25, 2.75],
            ],
        }
        const drawn = readGeometry(translateGeometry(src(line), 1, 1) ?? undefined)
        const imported = readGeometry(
            translateGeometry(src(line, 'geojson'), 1, 1) ?? undefined
        )
        expect(geometryPositions(drawn)).toEqual([
            [1, 2],
            [2, 4],
        ])
        expect(geometryPositions(imported)).toEqual([
            [1.4, 1.6],
            [2.25, 3.75],
        ])
    })
})

describe('replacePositions', () => {
    const line: SurfaceGeometry = {
        type: 'LineString',
        coordinates: [
            [0, 0],
            [1, 1],
        ],
    }
    const single: SurfaceGeometry = {
        type: 'MultiPolygon',
        coordinates: [[square(0, 0, 10)]],
    }

    it.each([
        ['holes', holed],
        ['islands', islands],
        ['branches', branches],
        ['a line', line],
        ['a one-part MultiPolygon', single],
    ])('round-trips %s', (_, geometry) => {
        expect(
            replacePositions(geometry, geometryRings(geometry).flat())
        ).toEqual(geometry)
    })

    it('moves a ring start and its closing point together', () => {
        const positions = geometryRings(holed).flat()
        positions[4] = [30, 35]
        const moved = replacePositions(holed, positions)
        expect(moved.type).toBe('Polygon')
        const hole = (moved.coordinates as SurfacePosition[][])[1]
        expect(hole?.[0]).toEqual([30, 35])
        expect(hole?.at(-1)).toEqual([30, 35])
        expect((moved.coordinates as SurfacePosition[][])[0]).toEqual(
            holed.coordinates[0]
        )
    })
})

describe('anchors of a multi-ring path', () => {
    const path = () => ({
        vertices: ringAnchors(geometryRings(islands), 0, 0, true),
    })

    it('line up with the positions, without the closing anchors', () => {
        expect(
            positionAnchors(path()).map((a: { x: number; y: number }) => [
                a.x,
                a.y,
            ])
        ).toEqual(geometryRings(islands).flat())
    })

    it('moving a ring start carries only its own closing anchor', () => {
        const p = path()
        moveAnchor(p, positionAnchors(p)[4], 7, 8)
        expect([p.vertices[9].x, p.vertices[9].y]).toEqual([7, 8])
        expect([p.vertices[4].x, p.vertices[4].y]).toEqual([0.5, 0.5])
    })
})

describe('ringAnchors', () => {
    it('starts each ring with M and closes area rings with Z', () => {
        const anchors = ringAnchors(geometryRings(holed), 0, 0, true)
        const commands = anchors.map((a: { command: string }) => a.command)
        expect(commands).toEqual([
            'M', 'L', 'L', 'L', 'Z',
            'M', 'L', 'L', 'L', 'Z',
        ])
    })

    it('leaves line parts open', () => {
        const anchors = ringAnchors(geometryRings(branches), 0, 0, false)
        expect(anchors.map((a: { command: string }) => a.command)).toEqual([
            'M', 'L', 'M', 'L', 'L',
        ])
    })

    it('is relative to the given origin', () => {
        const [first] = ringAnchors(geometryRings(islands), 0, 0, true)
        expect([first.x, first.y]).toEqual([0.5, 0.5])
        const [shifted] = ringAnchors(geometryRings(islands), 1, 1, true)
        expect([shifted.x, shifted.y]).toEqual([-0.5, -0.5])
    })
})

describe('areaHatchStep with holes', () => {
    it('subtracts holes from the area', () => {
        const solid = areaHatchStep(
            src({ type: 'Polygon', coordinates: [square(0, 0, 1000)] })
        )
        const mostlyHole = areaHatchStep(
            src({
                type: 'Polygon',
                coordinates: [square(0, 0, 1000), square(10, 10, 980)],
            })
        )
        expect(mostlyHole).toBeLessThan(solid)
    })
})
