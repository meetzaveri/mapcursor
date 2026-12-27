import { attachStrokeCounterScale } from '../../utils/handleScale'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShapeLike = any

export interface PathTrace {
    el: SVGPathElement
    destroy(): void
}

// A stroke that copies a shape's outline, every part and hole included, and
// keeps a constant width on screen. The caller places the element.
export function tracePath(
    two: ShapeLike,
    pathEl: Element,
    widthPx: number,
    scale: number,
    attributes: Record<string, string>
): PathTrace {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    el.setAttribute('fill', 'none')
    el.setAttribute('stroke-linecap', 'round')
    el.setAttribute('stroke-linejoin', 'round')
    Object.entries(attributes).forEach(([name, value]) =>
        el.setAttribute(name, value)
    )
    const syncD = (): void => {
        const d = pathEl.getAttribute('d')
        if (d) el.setAttribute('d', d)
    }
    syncD()
    const observer = new MutationObserver(syncD)
    observer.observe(pathEl, { attributes: true, attributeFilter: ['d'] })
    const detachScale = attachStrokeCounterScale(
        (width) => el.setAttribute('stroke-width', String(width)),
        widthPx,
        two,
        scale
    )
    return {
        el,
        destroy(): void {
            observer.disconnect()
            detachScale()
            el.remove()
        },
    }
}
