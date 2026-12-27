export interface SurfaceBounds {
    left: number
    top: number
    right: number
    bottom: number
}

// How many worlds to move the view by. The basemap repeats every world width but
// the ink exists once, so this picks the copy of the world that has the ink:
//   1. ink already in view: stay, so nothing on screen ever moves
//   2. ink in view on another copy: go to the nearest such copy
//   3. otherwise: stay within half a world of the ink (or the anchor, at 0), so
//      new shapes land on the same copy as the rest
export function worldsToShift(
    view: SurfaceBounds,
    worldWidth: number,
    ink: readonly SurfaceBounds[]
): number {
    let nearest: number | null = null
    let left = Infinity
    let right = -Infinity

    for (const b of ink) {
        left = Math.min(left, b.left)
        right = Math.max(right, b.right)
        if (b.bottom < view.top || b.top > view.bottom) continue
        const min = Math.ceil((b.left - view.right) / worldWidth)
        const max = Math.floor((b.right - view.left) / worldWidth)
        if (min > max) continue
        if (min <= 0 && max >= 0) return 0
        const worlds = min > 0 ? min : max
        if (nearest === null || Math.abs(worlds) < Math.abs(nearest)) {
            nearest = worlds
        }
    }
    if (nearest !== null) return nearest

    const home = ink.length > 0 ? (left + right) / 2 : 0
    const centre = (view.left + view.right) / 2
    return Math.round((home - centre) / worldWidth) || 0
}
