import type { Pt } from './roadGraph'

const SPIKE_EPSILON = 1e-3
const REVERSAL_COSINE = -0.995

export function pathLength(path: readonly Pt[]): number {
    let length = 0
    for (let i = 1; i < path.length; i++) {
        const a = path[i - 1]!
        const b = path[i]!
        length += Math.hypot(b.x - a.x, b.y - a.y)
    }
    return length
}

export function removeSpikes(path: readonly Pt[]): Pt[] {
    const out: Pt[] = []
    for (const p of path) {
        for (;;) {
            const top = out[out.length - 1]
            const below = out[out.length - 2]
            if (!top || !below || !isReversal(below, top, p)) break
            out.pop()
        }
        const top = out[out.length - 1]
        if (top && samePoint(top, p)) continue
        out.push(p)
    }
    return out
}

function isReversal(a: Pt, b: Pt, c: Pt): boolean {
    const ux = b.x - a.x
    const uy = b.y - a.y
    const vx = c.x - b.x
    const vy = c.y - b.y
    const lu = Math.hypot(ux, uy)
    const lv = Math.hypot(vx, vy)
    if (lu < SPIKE_EPSILON || lv < SPIKE_EPSILON) return false
    return (ux * vx + uy * vy) / (lu * lv) < REVERSAL_COSINE
}

function samePoint(a: Pt, b: Pt): boolean {
    return (
        Math.abs(a.x - b.x) < SPIKE_EPSILON &&
        Math.abs(a.y - b.y) < SPIKE_EPSILON
    )
}

export function simplifyPolyline(
    points: readonly Pt[],
    tolerance: number
): Pt[] {
    if (points.length <= 2) return [...points]
    const keep = new Array<boolean>(points.length).fill(false)
    keep[0] = true
    keep[points.length - 1] = true
    const stack: [number, number][] = [[0, points.length - 1]]
    while (stack.length > 0) {
        const [first, last] = stack.pop()!
        let worst = -1
        let worstDistance = tolerance
        for (let i = first + 1; i < last; i++) {
            const d = distanceToSegment(
                points[i]!,
                points[first]!,
                points[last]!
            )
            if (d > worstDistance) {
                worst = i
                worstDistance = d
            }
        }
        if (worst < 0) continue
        keep[worst] = true
        stack.push([first, worst], [worst, last])
    }
    return points.filter((_, i) => keep[i])
}

export function distanceToPolyline(p: Pt, line: readonly Pt[]): number {
    let best = Infinity
    for (let i = 1; i < line.length; i++) {
        best = Math.min(best, distanceToSegment(p, line[i - 1]!, line[i]!))
    }
    return best
}

function distanceToSegment(p: Pt, a: Pt, b: Pt): number {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lengthSq = dx * dx + dy * dy
    const t =
        lengthSq === 0
            ? 0
            : Math.max(
                  0,
                  Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq)
              )
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
