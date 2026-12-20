import { describe, expect, it } from 'vitest'
import { viewForBounds } from '../baseTypes/mercator'
import { isOutlinedKind, parseBoundingBox, parseOutline } from './placeOutline'

const square = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
    [0, 0],
]

describe('placeOutline', () => {
    it('outlines districts and counties but not settlements', () => {
        expect(isOutlinedKind('state_district')).toBe(true)
        expect(isOutlinedKind('county')).toBe(true)
        expect(isOutlinedKind('state')).toBe(true)
        expect(isOutlinedKind('city')).toBe(false)
        expect(isOutlinedKind(undefined)).toBe(false)
    })

    it('reads Nominatim boundingbox order (south, north, west, east)', () => {
        expect(parseBoundingBox(['30.76', '31.71', '76.98', '78.31'])).toEqual({
            west: 76.98,
            south: 30.76,
            east: 78.31,
            north: 31.71,
        })
        expect(parseBoundingBox(['x', '1', '2', '3'])).toBeUndefined()
    })

    it('opens the closed ring of a Polygon', () => {
        expect(
            parseOutline({ type: 'Polygon', coordinates: [square] })
        ).toHaveLength(4)
    })

    it('keeps the largest polygon of a MultiPolygon', () => {
        const small = square.map(([x, y]) => [(x ?? 0) + 5, (y ?? 0) / 10])
        const big = square.map(([x, y]) => [(x ?? 0) * 3, (y ?? 0) * 3])
        const outline = parseOutline({
            type: 'MultiPolygon',
            coordinates: [[small], [big]],
        })
        expect(outline?.[2]).toEqual([3, 3])
    })

    it('ignores points and malformed geometry', () => {
        expect(
            parseOutline({ type: 'Point', coordinates: [1, 2] })
        ).toBeUndefined()
        expect(
            parseOutline({ type: 'Polygon', coordinates: [[[0, 'x']]] })
        ).toBeUndefined()
    })

    it('caps very detailed rings', () => {
        const ring = Array.from({ length: 2000 }, (_, i) => {
            const t = (i / 2000) * Math.PI * 2
            return [Math.cos(t), Math.sin(t)]
        })
        expect(
            parseOutline({ type: 'Polygon', coordinates: [ring] })?.length
        ).toBe(600)
    })
})

describe('viewForBounds', () => {
    const viewport = { width: 1200, height: 800, padding: 80 }
    const shimlaDistrict = {
        west: 76.9888719,
        south: 30.7640334,
        east: 78.3171097,
        north: 31.7140399,
    }

    it('centres on the bounds and zooms out to fit them', () => {
        const view = viewForBounds(shimlaDistrict, viewport, 15)
        expect(view.lngLat[0]).toBeCloseTo(77.653, 2)
        expect(view.lngLat[1]).toBeCloseTo(31.239, 1)
        expect(view.zoom).toBeGreaterThan(8)
        expect(view.zoom).toBeLessThan(10)
    })

    it('never zooms in past the cap', () => {
        const tiny = { west: 77, south: 31, east: 77.0001, north: 31.0001 }
        expect(viewForBounds(tiny, viewport, 15).zoom).toBe(15)
    })
})
