import { pathLength, simplifyPolyline } from './polylineOps'
import { routeStrokeAlongRoads } from './strokeToRoute'
import { TURN_PENALTY_METERS, readFreshRoadGraph } from './roadSnap'
import type { Pt } from './roadGraph'

const CORRIDOR_PX = 60
const ENDPOINT_RADIUS_PX = 80
const GUIDE_TOLERANCE_PX = 4
const CORNER_TOLERANCE_PX = 20
const FALLBACK_TOLERANCE_PX = 2

export type StrokeSnapOutcome =
    | { ok: true; path: Pt[] }
    | { ok: false; reason: 'no-roads-loaded' | 'no-match' }

export function snapStrokeToRoads(
    stroke: Pt[],
    scale: number
): StrokeSnapOutcome {
    const g = readFreshRoadGraph()
    if (!g) return { ok: false, reason: 'no-roads-loaded' }
    const px = 1 / (scale || 1)
    const path = routeStrokeAlongRoads(g, stroke, {
        corridor: CORRIDOR_PX * px,
        endpointRadius: ENDPOINT_RADIUS_PX * px,
        turnPenalty: TURN_PENALTY_METERS * g.unitsPerMeter,
        guideTolerance: GUIDE_TOLERANCE_PX * px,
        cornerTolerance: CORNER_TOLERANCE_PX * px,
    })
    return path ? { ok: true, path } : { ok: false, reason: 'no-match' }
}

export function simplifyStroke(stroke: Pt[], scale: number): Pt[] {
    return simplifyPolyline(stroke, FALLBACK_TOLERANCE_PX / (scale || 1))
}

export function strokeLengthPx(stroke: Pt[], scale: number): number {
    return pathLength(stroke) * (scale || 1)
}
