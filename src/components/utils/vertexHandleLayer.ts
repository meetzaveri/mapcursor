import Two from 'two.js'
import { CAMERA_CHANGED_EVENT } from '../../constants/misc'
import { positionAnchors } from '../../factory/ringPath'
import { scheduleRender } from '../../utils/renderScheduler'
import { spacedVertices } from '../../utils/spacedVertices'
import { markSelectionChrome } from '../../utils/svgExportShared'
import {
    selectionHandleRadiusPx,
    selectionHandleHitRadiusPx,
    HANDLE_STROKE,
    SELECTION_HANDLE_FILL,
    SELECTION_HANDLE_LINEWIDTH_PX,
    SELECTION_OUTLINE_PX,
} from '../../utils/selectionTheme'
import { tracePath } from './tracePath'
import type { PathTrace } from './tracePath'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShapeLike = any

interface Handle {
    dot: ShapeLike
    hit: ShapeLike
}

export interface VertexHandleLayer {
    moveHandle(index: number, x: number, y: number): void
    beginDrag(index: number): void
    endDrag(): void
    refresh(): void
    destroy(): void
}

export interface VertexHandleLayerOptions {
    two: ShapeLike
    group: ShapeLike
    path: ShapeLike
    componentId: string
    onGrab: (index: number, e: MouseEvent) => void
}

const ZOOM_STEPS_PER_OCTAVE = 4
const VIEWPORT_MARGIN = 0.5
const SETTLE_MS = 120

const zoomStepOf = (scale: number): number =>
    Math.floor(Math.log2(scale) * ZOOM_STEPS_PER_OCTAVE)

// The outline and vertex dots of the selected shape, on top of the whole scene. A dot costs
// a DOM write on every zoom tick, so only dots that would not overlap and are
// near the viewport exist. That set changes when the zoom crosses a step or the
// camera settles, never per tick.
export function createVertexHandleLayer({
    two,
    group,
    path,
    componentId,
    onGrab,
}: VertexHandleLayerOptions): VertexHandleLayer {
    const layer = new (Two as ShapeLike).Group()
    const shown = new Map<number, Handle>()
    let picked = new Set<number>()
    let step = NaN
    let dragged: number | null = null
    let dragging = false
    let destroyed = false
    let settleTimer: ReturnType<typeof setTimeout> | null = null
    let follower: MutationObserver | null = null
    let outline: PathTrace | null = null

    const place = (handle: Handle, x: number, y: number): void => {
        handle.dot.translation.set(x, y)
        handle.hit.translation.set(x, y)
    }

    const rescale = (scale: number): void => {
        shown.forEach(({ dot, hit }) => {
            dot.scale = 1 / scale
            hit.scale = 1 / scale
        })
    }

    const isNearViewport = (scale: number) => {
        const { x: tx, y: ty } = two.scene.translation
        const mx = two.width * VIEWPORT_MARGIN
        const my = two.height * VIEWPORT_MARGIN
        return (v: ShapeLike): boolean => {
            const sx = (group.translation.x + v.x) * scale + tx
            const sy = (group.translation.y + v.y) * scale + ty
            return (
                sx > -mx &&
                sx < two.width + mx &&
                sy > -my &&
                sy < two.height + my
            )
        }
    }

    const wire = (): void => {
        if (destroyed) return
        const layerEl: SVGGElement | undefined = layer._renderer?.elem
        if (layerEl && !follower) {
            markSelectionChrome(layer)
            layerEl.dataset.vertexOwner = group.id
            layerEl.addEventListener('mousedown', onMouseDown)
            follower = followTransform(group, layerEl)
            const pathEl: Element | undefined = path._renderer?.elem
            if (pathEl) {
                outline = tracePath(
                    two,
                    pathEl,
                    SELECTION_OUTLINE_PX,
                    two.scene.scale,
                    {
                        class: 'mc-selection-outline',
                        stroke: HANDLE_STROKE,
                        'pointer-events': 'none',
                    }
                )
                layerEl.prepend(outline.el)
            }
        }
        shown.forEach(({ dot, hit }, index) => {
            const el: SVGElement | undefined = hit._renderer?.elem
            if (!el || el.hasAttribute('data-vertex-index')) return
            el.setAttribute('class', 'dragger-picker is-vertex-handle')
            el.setAttribute('data-vertex-index', String(index))
            el.setAttribute('data-component-id', componentId)
            el.style.cursor = 'move'
            dot._renderer.elem.style.pointerEvents = 'none'
        })
    }

    const update = (verticesChanged: boolean): void => {
        const scale = two.scene.scale
        if (destroyed || dragging || !(scale > 0)) return
        const anchors = positionAnchors(path)
        const nextStep = zoomStepOf(scale)
        if (verticesChanged || nextStep !== step) {
            step = nextStep
            const stepScale = 2 ** (step / ZOOM_STEPS_PER_OCTAVE)
            const spacingPx =
                selectionHandleRadiusPx() * 2 + SELECTION_HANDLE_LINEWIDTH_PX
            const first = dragged === null ? picked : [dragged, ...picked]
            picked = spacedVertices(anchors, spacingPx / stepScale, first)
        }

        const near = isNearViewport(scale)
        const removed: ShapeLike[] = []
        shown.forEach((handle, index) => {
            if (picked.has(index) && near(anchors[index])) return
            removed.push(handle.dot, handle.hit)
            shown.delete(index)
        })
        if (removed.length > 0) layer.remove(removed)

        const added: ShapeLike[] = []
        picked.forEach((index) => {
            const anchor = anchors[index]
            const existing = shown.get(index)
            if (existing) {
                if (verticesChanged) place(existing, anchor.x, anchor.y)
                return
            }
            if (!near(anchor)) return
            const handle = makeHandle()
            place(handle, anchor.x, anchor.y)
            shown.set(index, handle)
            added.push(handle.dot, handle.hit)
        })
        if (added.length > 0) layer.add(added)
        rescale(scale)
        if (added.length > 0 || removed.length > 0 || verticesChanged) {
            scheduleRender(two, wire)
        }
    }

    const settle = (): void => {
        if (settleTimer !== null) clearTimeout(settleTimer)
        settleTimer = setTimeout(() => update(false), SETTLE_MS)
    }

    const onZoom = (): void => {
        const scale = two.scene.scale
        if (!(scale > 0)) return
        if (zoomStepOf(scale) !== step && !dragging) update(false)
        else rescale(scale)
    }

    function onMouseDown(e: MouseEvent): void {
        const index = (e.target as Element).getAttribute('data-vertex-index')
        if (index !== null) onGrab(Number(index), e)
    }

    // A deleted shape does not unmount its component, so the layer has to
    // notice that its shape has left the scene.
    const onSceneUpdate = (): void => {
        if (group.parent !== two.scene) {
            destroy()
            return
        }
        const { x, y } = group.translation
        if (layer.translation.x === x && layer.translation.y === y) return
        layer.translation.set(x, y)
        settle()
    }

    const destroy = (): void => {
        if (destroyed) return
        destroyed = true
        if (settleTimer !== null) clearTimeout(settleTimer)
        follower?.disconnect()
        outline?.destroy()
        layer._renderer?.elem?.removeEventListener('mousedown', onMouseDown)
        window.removeEventListener('zoomChanged', onZoom)
        window.removeEventListener(CAMERA_CHANGED_EVENT, settle)
        two.unbind('update', onSceneUpdate)
        two.remove(layer)
        scheduleRender(two)
    }

    layer.translation.set(group.translation.x, group.translation.y)
    two.add(layer)
    two.bind('update', onSceneUpdate)
    window.addEventListener('zoomChanged', onZoom)
    window.addEventListener(CAMERA_CHANGED_EVENT, settle)
    update(true)

    return {
        moveHandle(index, x, y): void {
            const handle = shown.get(index)
            if (handle) place(handle, x, y)
        },
        beginDrag(index): void {
            dragged = index
            dragging = true
        },
        endDrag(): void {
            dragging = false
            update(true)
        },
        refresh: () => update(true),
        destroy,
    }
}

function makeHandle(): Handle {
    const { Circle } = Two as ShapeLike
    const dot = new Circle(0, 0, selectionHandleRadiusPx())
    dot.fill = SELECTION_HANDLE_FILL
    dot.stroke = HANDLE_STROKE
    dot.linewidth = SELECTION_HANDLE_LINEWIDTH_PX
    const hit = new Circle(0, 0, selectionHandleHitRadiusPx())
    hit.fill = 'transparent'
    hit.noStroke()
    return { dot, hit }
}

// The move-drag fast path writes the shape's transform attribute directly and
// skips two.update(), so the layer mirrors the attribute.
function followTransform(
    group: ShapeLike,
    layerEl: SVGGElement
): MutationObserver | null {
    const groupEl: SVGGElement | undefined = group._renderer?.elem
    if (!groupEl) return null
    const observer = new MutationObserver(() => {
        const transform = groupEl.getAttribute('transform')
        if (transform) layerEl.setAttribute('transform', transform)
    })
    observer.observe(groupEl, {
        attributes: true,
        attributeFilter: ['transform'],
    })
    return observer
}
