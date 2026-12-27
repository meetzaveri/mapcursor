import { scheduleRender } from '../../utils/renderScheduler'
import { tracePath } from './tracePath'
import type { PathTrace } from './tracePath'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShapeLike = any

export const HIT_BAND_PX = 22

// A transparent stroke that makes a thin outline easy to press.
export function attachHitBand(
    two: ShapeLike,
    path: ShapeLike,
    currentScale: () => number
): () => void {
    let cancelled = false
    let band: PathTrace | null = null

    scheduleRender(two, () => {
        if (cancelled) return
        const pathEl = document.getElementById(path.id)
        if (!pathEl) return
        pathEl.style.cursor = 'move'
        band = tracePath(two, pathEl, HIT_BAND_PX, currentScale(), {
            stroke: 'transparent',
            'pointer-events': 'stroke',
        })
        band.el.style.cursor = 'move'
        pathEl.parentNode?.insertBefore(band.el, pathEl)
    })

    return (): void => {
        cancelled = true
        band?.destroy()
    }
}
