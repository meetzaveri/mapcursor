import { describe, expect, it } from 'vitest'
import { buildRoadGraph } from './roadGraph'
import type { Pt, RoadPolyline } from './roadGraph'
import { routeStrokeAlongRoads, splitAtCorners } from './strokeToRoute'
import { removeSpikes, simplifyPolyline } from './polylineOps'

const STEP = 100
const SIZE = 3

function gridRoads(): RoadPolyline[] {
    const ticks = Array.from({ length: SIZE + 1 }, (_, i) => i * STEP)
    const rows = ticks.map((y) => ({
        roadClass: 'street',
        points: ticks.map((x) => ({ x, y })),
    }))
    const cols = ticks.map((x) => ({
        roadClass: 'street',
        points: ticks.map((y) => ({ x, y })),
    }))
    return [...rows, ...cols]
}

const tuning = {
    corridor: 60,
    endpointRadius: 80,
    turnPenalty: 30,
    guideTolerance: 4,
    cornerTolerance: 20,
}

describe('routeStrokeAlongRoads', () => {
    const g = buildRoadGraph(gridRoads(), { unitsPerMeter: 1 })

    it('follows the roads a wobbly sketch traces', () => {
        const stroke: Pt[] = []
        for (let x = 30; x <= 296; x += 8) stroke.push({ x, y: 6 + (x % 3) })
        for (let y = 10; y <= 270; y += 8) stroke.push({ x: 307, y })

        const path = routeStrokeAlongRoads(g, stroke, tuning)
        expect(path).not.toBeNull()
        const route = path!
        expect(route[0]!.y).toBeCloseTo(0)
        expect(route[route.length - 1]!.x).toBeCloseTo(SIZE * STEP)
        route.forEach((p) => {
            const onTopRow = Math.abs(p.y) < 1e-6
            const onRightColumn = Math.abs(p.x - SIZE * STEP) < 1e-6
            expect(onTopRow || onRightColumn).toBe(true)
        })
    })

    it('detours to the only bridge when the sketch crosses a river', () => {
        const shifted = (roads: RoadPolyline[], dx: number): RoadPolyline[] =>
            roads.map((r) => ({
                ...r,
                points: r.points.map((p) => ({ x: p.x + dx, y: p.y })),
            }))
        const bridge = {
            roadClass: 'primary',
            points: [
                { x: 300, y: 300 },
                { x: 600, y: 300 },
            ],
        }
        const banks = buildRoadGraph(
            [...gridRoads(), ...shifted(gridRoads(), 600), bridge],
            { unitsPerMeter: 1 }
        )
        const stroke: Pt[] = []
        for (let x = 30; x <= 870; x += 8) stroke.push({ x, y: 5 })

        const route = routeStrokeAlongRoads(banks, stroke, tuning)
        expect(route).not.toBeNull()
        expect(route!.some((p) => p.x === 300 && p.y === 300)).toBe(true)
        expect(route!.some((p) => p.x === 600 && p.y === 300)).toBe(true)
        expect(route![route!.length - 1]!.x).toBeGreaterThan(600)
    })

    it('gives up when the sketch is nowhere near a road', () => {
        const far = [
            { x: 1000, y: 1000 },
            { x: 1200, y: 1000 },
        ]
        expect(routeStrokeAlongRoads(g, far, tuning)).toBeNull()
    })
})

describe('splitAtCorners', () => {
    it('splits a sketch that doubles back, and leaves smooth ones whole', () => {
        const out: Pt[] = []
        for (let x = 0; x <= 200; x += 10) out.push({ x, y: 0 })
        const back: Pt[] = []
        for (let x = 190; x >= 0; x -= 10) back.push({ x, y: 30 })
        const uturn = [...out, { x: 200, y: 30 }, ...back]
        expect(splitAtCorners(uturn, 20).length).toBeGreaterThan(1)
        expect(splitAtCorners(out, 20)).toHaveLength(1)
    })
})

describe('removeSpikes', () => {
    it('cuts out-and-back detours', () => {
        const path = [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 15, y: 0 },
            { x: 12, y: 0 },
            { x: 12, y: 10 },
        ]
        expect(removeSpikes(path)).toEqual([
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 12, y: 0 },
            { x: 12, y: 10 },
        ])
    })
})

describe('simplifyPolyline', () => {
    it('drops points within tolerance of the line', () => {
        const pts = [
            { x: 0, y: 0 },
            { x: 5, y: 0.5 },
            { x: 10, y: 0 },
            { x: 10, y: 10 },
        ]
        expect(simplifyPolyline(pts, 1)).toEqual([
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 10, y: 10 },
        ])
    })
})
