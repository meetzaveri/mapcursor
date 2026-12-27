import { resolveShapeFromPath } from '../utils/canvasUtils'

export const VIEW_ONLY_CLASS = 'view-only'
const INSPECTED_CLASS = 'is-inspected'
const CLICK_SLOP_PX = 6

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TwoLike = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GroupLike = any

export interface ViewerInspect {
    press: (e: MouseEvent) => void
    // Undefined for a drag, null for a click on empty map.
    release: (e: MouseEvent) => GroupLike | null | undefined
}

// In view-only mode CSS makes every shape ignore the pointer, so no element's
// own editing listeners can run. Lift that just long enough to hit-test.
function groupAtPoint(two: TwoLike, x: number, y: number): GroupLike | null {
    const root = document.getElementById('main-two-root')
    root?.classList.remove(VIEW_ONLY_CLASS)
    const path: Element[] = []
    let el = document.elementFromPoint(x, y)
    while (el) {
        path.push(el)
        el = el.parentElement
    }
    root?.classList.add(VIEW_ONLY_CLASS)
    const { shape } = resolveShapeFromPath(path, two)
    return shape?.elementData?.id && shape.children?.[0] ? shape : null
}

export function createViewerInspect(two: TwoLike): ViewerInspect {
    let start: { x: number; y: number } | null = null

    const clearMark = (): void =>
        document
            .querySelectorAll(`.${INSPECTED_CLASS}`)
            .forEach((el) => el.classList.remove(INSPECTED_CLASS))

    return {
        press: (e) => {
            start = { x: e.clientX, y: e.clientY }
        },
        release: (e) => {
            if (!start) return undefined
            const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y)
            start = null
            if (moved > CLICK_SLOP_PX) return undefined
            clearMark()
            const group = groupAtPoint(two, e.clientX, e.clientY)
            if (group) {
                document
                    .getElementById(group.id)
                    ?.classList.add(INSPECTED_CLASS)
            }
            return group
        },
    }
}
