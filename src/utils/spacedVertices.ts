interface XY {
    x: number
    y: number
}

const KEY_STRIDE = 2 ** 21

// Picks vertices that are at least `spacing` apart. `first` is tried before the
// rest, so the vertices already on screen survive a zoom step.
export function spacedVertices(
    points: readonly XY[],
    spacing: number,
    first: Iterable<number> = []
): Set<number> {
    const picked = new Set<number>()
    if (!(spacing > 0)) {
        points.forEach((_, i) => picked.add(i))
        return picked
    }
    const grid = new Map<number, XY[]>()
    const cell = (v: number): number => Math.floor(v / spacing)

    const tryPick = (index: number): void => {
        const point = points[index]
        if (!point || picked.has(index)) return
        const cx = cell(point.x)
        const cy = cell(point.y)
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                const near = grid.get((cx + dx) * KEY_STRIDE + cy + dy)
                const crowded = near?.some(
                    (p) => Math.hypot(p.x - point.x, p.y - point.y) < spacing
                )
                if (crowded) return
            }
        }
        picked.add(index)
        const key = cx * KEY_STRIDE + cy
        const bucket = grid.get(key)
        if (bucket) bucket.push(point)
        else grid.set(key, [point])
    }

    for (const index of first) tryPick(index)
    points.forEach((_, index) => tryPick(index))
    return picked
}
