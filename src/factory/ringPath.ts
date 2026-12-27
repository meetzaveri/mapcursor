import Two from 'two.js'
import type { SurfacePosition } from '../types/base'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShapeLike = any

// Two.js only closes the LAST sub-path of a `closed` path, and an automatic
// path rewrites every command to M-then-L. A multi-ring shape is therefore a
// manual, open path whose commands are set per anchor: M starts each ring,
// and a trailing Z anchor closes it. Because of those extra Z anchors the
// vertex list does NOT map one-to-one onto positions; rebuild, never patch.
export function ringAnchors(
    rings: readonly SurfacePosition[][],
    originX: number,
    originY: number,
    closeRings: boolean
): ShapeLike[] {
    const { Anchor, Commands } = Two as ShapeLike
    const anchors: ShapeLike[] = []
    rings.forEach((ring) => {
        ring.forEach(([x, y], i) => {
            anchors.push(
                new Anchor(
                    x - originX,
                    y - originY,
                    0,
                    0,
                    0,
                    0,
                    i === 0 ? Commands.move : Commands.line
                )
            )
        })
        const first = ring[0]
        if (closeRings && first) {
            anchors.push(
                new Anchor(
                    first[0] - originX,
                    first[1] - originY,
                    0,
                    0,
                    0,
                    0,
                    Commands.close
                )
            )
        }
    })
    return anchors
}

// The anchors that stand for a position, in `geometryRings().flat()` order.
export function positionAnchors(path: ShapeLike): ShapeLike[] {
    const { Commands } = Two as ShapeLike
    return Array.from((path?.vertices ?? []) as ShapeLike[]).filter(
        (anchor) => anchor.command !== Commands.close
    )
}

// A ring's Z anchor repeats its first point, and bounds are measured from it.
export function moveAnchor(
    path: ShapeLike,
    anchor: ShapeLike,
    x: number,
    y: number
): void {
    const { Commands } = Two as ShapeLike
    anchor.x = x
    anchor.y = y
    if (anchor.command === Commands.move) {
        const anchors = Array.from(path.vertices as ShapeLike[])
        const rest = anchors.slice(anchors.indexOf(anchor) + 1)
        const end = rest.find((a) => a.command !== Commands.line)
        if (end?.command === Commands.close) {
            end.x = x
            end.y = y
        }
    }
    path._flagVertices = true
}

export function makeRingPath(
    rings: readonly SurfacePosition[][],
    originX: number,
    originY: number,
    closeRings: boolean
): ShapeLike {
    const { Path } = Two as ShapeLike
    return new Path(
        ringAnchors(rings, originX, originY, closeRings),
        false,
        false,
        true
    )
}

export function rewriteRingPath(
    path: ShapeLike,
    rings: readonly SurfacePosition[][],
    originX: number,
    originY: number,
    closeRings: boolean
): void {
    path.vertices = ringAnchors(rings, originX, originY, closeRings)
}

// Holes and islands must not depend on ring winding, which GeoJSON in the
// wild does not reliably follow. Two.js has no fill-rule, so set it on the
// node once it exists (after the first two.update()).
export function applyEvenOddFill(path: ShapeLike): void {
    const elem: Element | undefined = path?._renderer?.elem
    if (elem) elem.setAttribute('fill-rule', 'evenodd')
}
