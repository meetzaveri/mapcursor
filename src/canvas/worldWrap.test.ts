import { describe, expect, it } from 'vitest'
import { worldsToShift } from './worldWrap'
import type { SurfaceBounds } from './worldWrap'

const WORLD = 1000
const box = (x: number, half = 10, y = 0): SurfaceBounds => ({
    left: x - half,
    right: x + half,
    top: y - half,
    bottom: y + half,
})

describe('worldsToShift', () => {
    it('returns to the ink from either direction, any number of worlds away', () => {
        const ink = [box(0)]
        expect(worldsToShift(box(-1000), WORLD, ink)).toBe(1)
        expect(worldsToShift(box(1000), WORLD, ink)).toBe(-1)
        expect(worldsToShift(box(-3005), WORLD, ink)).toBe(3)
    })

    it('never moves while ink is in view', () => {
        expect(worldsToShift(box(1000), WORLD, [box(0), box(1005)])).toBe(0)
        expect(worldsToShift(box(700, 800), WORLD, [box(0)])).toBe(0)
    })

    it('reaches ink left on different copies', () => {
        const ink = [box(0), box(-1300)]
        expect(worldsToShift(box(-300), WORLD, ink)).toBe(-1)
        expect(worldsToShift(box(-1000), WORLD, ink)).toBe(1)
    })

    it('keeps a view with no ink within half a world of the ink', () => {
        expect(worldsToShift(box(600), WORLD, [box(0)])).toBe(-1)
        expect(worldsToShift(box(400), WORLD, [box(0)])).toBe(0)
        expect(worldsToShift(box(0), WORLD, [box(-650)])).toBe(-1)
    })

    it('ignores ink above or below the view', () => {
        expect(worldsToShift(box(400), WORLD, [box(-600, 10, 500)])).toBe(-1)
        expect(worldsToShift(box(30), WORLD, [box(0, 10, 500)])).toBe(0)
    })

    it('wraps around the anchor on an empty base', () => {
        expect(worldsToShift(box(2100), WORLD, [])).toBe(-2)
        expect(Object.is(worldsToShift(box(100), WORLD, []), 0)).toBe(true)
    })
})
