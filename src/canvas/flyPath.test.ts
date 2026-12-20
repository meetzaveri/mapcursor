import { describe, expect, it } from 'vitest'
import { createFlyPath, flyDurationMs } from './flyPath'

describe('createFlyPath', () => {
    const from = { x: 0, y: 0, width: 1000 }

    it('starts at the origin view and ends exactly on the target', () => {
        const to = { x: 50_000, y: -20_000, width: 800 }
        const path = createFlyPath(from, to)
        const start = path.at(0)
        expect(start.x).toBeCloseTo(0)
        expect(start.y).toBeCloseTo(0)
        expect(start.width).toBeCloseTo(1000)
        expect(path.at(1)).toEqual(to)
    })

    it('zooms out mid-flight on a long hop', () => {
        const path = createFlyPath(from, { x: 1e6, y: 0, width: 1000 })
        expect(path.at(0.5).width).toBeGreaterThan(10_000)
    })

    it('moves monotonically towards the target', () => {
        const path = createFlyPath(from, { x: 1e5, y: 0, width: 500 })
        let last = -Infinity
        for (let t = 0; t <= 1; t += 0.05) {
            const { x } = path.at(t)
            expect(x).toBeGreaterThanOrEqual(last - 1e-6)
            last = x
        }
    })

    it('handles a pure zoom without panning', () => {
        const path = createFlyPath(from, { x: 0, y: 0, width: 250 })
        expect(path.at(0.5).width).toBeCloseTo(500)
        expect(path.at(1).width).toBeCloseTo(250)
    })

    it('keeps short hops short and long hops capped', () => {
        const near = createFlyPath(from, { x: 100, y: 0, width: 1000 })
        const far = createFlyPath(from, { x: 1e9, y: 0, width: 1000 })
        expect(flyDurationMs(near)).toBeLessThan(flyDurationMs(far))
        expect(flyDurationMs(far)).toBeLessThanOrEqual(2400)
    })
})
