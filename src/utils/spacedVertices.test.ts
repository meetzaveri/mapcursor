import { describe, it, expect } from 'vitest'
import { spacedVertices } from './spacedVertices'

const row = (n: number) => Array.from({ length: n }, (_, x) => ({ x, y: -x }))

describe('spacedVertices', () => {
    it('keeps every vertex when they are far enough apart', () => {
        expect(spacedVertices(row(5), 1).size).toBe(5)
    })

    it('never picks two vertices closer than the spacing', () => {
        const points = row(200)
        const picked = [...spacedVertices(points, 10)].map((i) => points[i]!)
        expect(picked.length).toBeGreaterThan(10)
        picked.forEach((a, i) =>
            picked
                .slice(i + 1)
                .forEach((b) =>
                    expect(
                        Math.hypot(a.x - b.x, a.y - b.y)
                    ).toBeGreaterThanOrEqual(10)
                )
        )
    })

    it('prefers the vertices it is given', () => {
        expect(spacedVertices(row(10), 5, [7]).has(7)).toBe(true)
        expect(spacedVertices(row(10), 5).has(7)).toBe(false)
    })

    it('keeps the current picks when the spacing shrinks', () => {
        const coarse = spacedVertices(row(200), 20)
        const fine = spacedVertices(row(200), 5, coarse)
        coarse.forEach((i) => expect(fine.has(i)).toBe(true))
        expect(fine.size).toBeGreaterThan(coarse.size)
    })
})
