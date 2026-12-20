import { chooseSnap, componentOf, routeAlongRoads } from './roadGraph'
import type { Pt, RoadGraph, SnapResult } from './roadGraph'
import {
    distanceToPolyline,
    removeSpikes,
    simplifyPolyline,
} from './polylineOps'
import { roadClassWeight } from './roadClassWeight'

export interface StrokeRouteTuning {
    corridor: number
    endpointRadius: number
    turnPenalty: number
    guideTolerance: number
    cornerTolerance: number
}

const CORNER_COSINE = Math.cos((100 * Math.PI) / 180)
const CORNER_LOOKAHEAD = 4
const MAX_SETTLED = 250000

export function routeStrokeAlongRoads(
    g: RoadGraph,
    stroke: readonly Pt[],
    tuning: StrokeRouteTuning
): Pt[] | null {
    const first = stroke[0]
    const last = stroke[stroke.length - 1]
    if (!first || !last || stroke.length < 2) return null

    const start = chooseSnap(g, first, {
        radius: tuning.endpointRadius,
        fragmentPenalty: tuning.endpointRadius / 2,
    })
    if (!start) return null
    const component = componentOf(g, start)

    const path: Pt[] = []
    let from: SnapResult = start
    for (const piece of splitAtCorners(stroke, tuning.cornerTolerance)) {
        const end = piece[piece.length - 1]!
        const to = chooseSnap(g, end, {
            radius: tuning.endpointRadius,
            component,
        })
        if (!to) return null
        const guide = simplifyPolyline(piece, tuning.guideTolerance)
        const leg = routeAlongRoads(g, from, to, {
            turnPenalty: tuning.turnPenalty,
            maxCost: Infinity,
            maxSettled: MAX_SETTLED,
            edgeWeight: corridorWeight(g, guide, tuning.corridor),
        })
        if (!leg) return null
        path.push(...leg)
        from = to
    }

    const cleaned = removeSpikes(path)
    return cleaned.length >= 2 ? cleaned : null
}

function corridorWeight(
    g: RoadGraph,
    guide: readonly Pt[],
    corridor: number
): (edge: number) => number {
    const cache = new Map<number, number>()
    return (edge) => {
        const known = cache.get(edge)
        if (known !== undefined) return known
        const a = g.nodes[g.edgeA[edge]!]!
        const b = g.nodes[g.edgeB[edge]!]!
        const off =
            distanceToPolyline(
                { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
                guide
            ) / corridor
        const weight =
            roadClassWeight(g.edgeClass[edge] ?? '') * (1 + off * off)
        cache.set(edge, weight)
        return weight
    }
}

export function splitAtCorners(
    stroke: readonly Pt[],
    tolerance: number
): Pt[][] {
    const outline = simplifyPolyline(stroke, tolerance)
    const corners = new Set<Pt>()
    for (let i = 1; i < outline.length - 1; i++) {
        const a = outline[i - 1]!
        const b = outline[i]!
        const c = pointAhead(outline, i, tolerance * CORNER_LOOKAHEAD)
        if (turnCosine(a, b, c) < CORNER_COSINE) corners.add(b)
    }

    const pieces: Pt[][] = []
    let current: Pt[] = []
    for (const p of stroke) {
        current.push(p)
        if (corners.has(p)) {
            pieces.push(current)
            current = [p]
        }
    }
    if (current.length >= 2) pieces.push(current)
    return pieces
}

function pointAhead(
    outline: readonly Pt[],
    from: number,
    distance: number
): Pt {
    let travelled = 0
    for (let j = from + 1; j < outline.length; j++) {
        const a = outline[j - 1]!
        const b = outline[j]!
        const step = Math.hypot(b.x - a.x, b.y - a.y)
        if (travelled + step >= distance) {
            const t = step === 0 ? 0 : (distance - travelled) / step
            return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
        }
        travelled += step
    }
    return outline[outline.length - 1]!
}

function turnCosine(a: Pt, b: Pt, c: Pt): number {
    const ux = b.x - a.x
    const uy = b.y - a.y
    const vx = c.x - b.x
    const vy = c.y - b.y
    const lengths = Math.hypot(ux, uy) * Math.hypot(vx, vy)
    return lengths === 0 ? 1 : (ux * vx + uy * vy) / lengths
}
