import { HANDLE_STROKE } from '../../constants/misc'
import { attachStrokeCounterScale } from '../../utils/handleScale'
import { scheduleRender } from '../../utils/renderScheduler'
import { SELECTION_CHROME_ATTR } from '../../utils/svgExportShared'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShapeLike = any

const OUTLINE_PX = 1.5
const DASH_PX = 6
const GAP_PX = 4

export const SELECTION_OUTLINE_CLASS = 'mc-selection-outline'

export interface SelectionOutline {
    setVisible: (visible: boolean) => void
    destroy: () => void
}

// The selection marker for shapes without vertex handles (multi-part
// shapes, polygons with holes). It copies the shape's `d`, so every part
// and hole is traced, and it never takes a click.
export function attachSelectionOutline({
    two,
    path,
    componentId,
    zuiRef,
}: {
    two: ShapeLike
    path: ShapeLike
    componentId: string
    zuiRef: { current: ShapeLike }
}): SelectionOutline {
    let cancelled = false
    let visible = false
    let outlineEl: SVGPathElement | null = null
    let observer: MutationObserver | null = null
    let detachScale: (() => void) | null = null

    const applyVisibility = (): void => {
        outlineEl?.setAttribute('visibility', visible ? 'visible' : 'hidden')
    }

    scheduleRender(two, () => {
        if (cancelled) return
        const pathEl = document.getElementById(path.id)
        if (!pathEl) return
        const el = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'path'
        )
        el.setAttribute('class', SELECTION_OUTLINE_CLASS)
        el.setAttribute(SELECTION_CHROME_ATTR, '1')
        el.setAttribute('data-component-id', componentId)
        el.setAttribute('fill', 'none')
        el.setAttribute('stroke', HANDLE_STROKE)
        el.setAttribute('stroke-linejoin', 'round')
        el.setAttribute('stroke-linecap', 'round')
        el.setAttribute('pointer-events', 'none')
        const syncD = (): void => {
            const d = pathEl.getAttribute('d')
            if (d) el.setAttribute('d', d)
        }
        syncD()
        pathEl.parentNode?.insertBefore(el, pathEl.nextSibling)
        observer = new MutationObserver(syncD)
        observer.observe(pathEl, { attributes: true, attributeFilter: ['d'] })
        detachScale = attachStrokeCounterScale(
            (w) => {
                const k = w / OUTLINE_PX
                el.setAttribute('stroke-width', String(w))
                el.setAttribute(
                    'stroke-dasharray',
                    `${DASH_PX * k} ${GAP_PX * k}`
                )
            },
            OUTLINE_PX,
            two,
            zuiRef.current?.zui?.scale ?? two?.scene?.scale ?? 1
        )
        outlineEl = el
        applyVisibility()
    })

    return {
        setVisible(next: boolean): void {
            visible = next
            applyVisibility()
        },
        destroy(): void {
            cancelled = true
            observer?.disconnect()
            detachScale?.()
            outlineEl?.remove()
        },
    }
}
