import type { MutableRefObject } from 'react'
import {
    attachHandleCounterScale,
    attachStrokeCounterScale,
} from '../../utils/handleScale'
import { scheduleRender } from '../../utils/renderScheduler'
import { areaFillFor } from '../../utils/areaFill'
import {
    geometryPositions,
    geometryRings,
    isImported,
    isMultiRing,
    lineGeometry,
    polygonGeometry,
    readGeometry,
    setGeometry,
} from '../../utils/geometry'
import { rewriteRingPath } from '../../factory/ringPath'
import type { ComponentMetadata } from '../../types/base'
import {
    selectionHandleRadiusPx,
    selectionHandleHitRadiusPx,
    HANDLE_STROKE,
    SELECTION_HANDLE_FILL,
    SELECTION_HANDLE_LINEWIDTH_PX,
} from '../../utils/selectionTheme'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShapeLike = any

export const HIT_BAND_PX = 22

export const VERTEX_PATH_REVERTED_EVENT = 'vertexPathReverted'

export const VERTEX_PATH_TYPES: ReadonlySet<string> = new Set(['route', 'area'])

export interface VertexPathRevertedDetail {
    id: string
    metadata: ComponentMetadata
}

export interface VertexHandlesOptions {
    two: ShapeLike
    group: ShapeLike
    path: ShapeLike
    componentId: string
    zuiRef: MutableRefObject<ShapeLike>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    persistRef: MutableRefObject<((id: string, patch: any) => void) | undefined>
    idRef: MutableRefObject<string>
    groupRef: MutableRefObject<ShapeLike>
    pathRef: MutableRefObject<ShapeLike>
    hitBandPx?: number
}

export interface VertexHandles {
    handles: ShapeLike[]
    setVisible(visible: boolean): void
    destroy(): void
}

// The circles exist only while the shape is selected: an imported polygon has
// hundreds of vertices, and every node in the scene is paid for on each zoom.
// `handles` is one array mutated in place, so callers may hold on to it.
export function attachVertexHandles({
    two,
    group,
    path,
    componentId,
    zuiRef,
    persistRef,
    idRef,
    groupRef,
    pathRef,
    hitBandPx = HIT_BAND_PX,
}: VertexHandlesOptions): VertexHandles {
    const handles: ShapeLike[] = []
    let visible = false
    let detachHandleScale: (() => void) | null = null
    let cleanups: Array<() => void> = []

    const currentScale = (): number =>
        zuiRef.current?.zui?.scale ?? two?.scene?.scale ?? 1

    const detachHitBand = attachHitBand(two, path, hitBandPx, currentScale)

    const wireHandles = (): void => {
        handles.forEach((handle, index) => {
            const dotEl = document.getElementById(handle.id)
            if (dotEl) dotEl.style.pointerEvents = 'none'

            const el = document.getElementById(handle.hitHandle?.id)
            if (!el) return
            el.style.cursor = 'move'
            el.setAttribute('class', 'dragger-picker is-vertex-handle')
            el.setAttribute('data-vertex-index', String(index))
            el.setAttribute('data-component-id', componentId)
            el.style.pointerEvents = 'auto'

            const onMouseDown = (e: MouseEvent): void => {
                e.preventDefault()
                e.stopPropagation()

                const onMove = (me: MouseEvent): void => {
                    const z = zuiRef.current
                    const grp = groupRef.current
                    const pth = pathRef.current
                    if (!z?.zui || !grp || !pth) return
                    const surface = z.zui.clientToSurface(
                        me.clientX,
                        me.clientY
                    )
                    const vertex = pth.vertices[index]
                    if (!vertex) return
                    vertex.x = surface.x - grp.translation.x
                    vertex.y = surface.y - grp.translation.y
                    handle.translation.x = vertex.x
                    handle.translation.y = vertex.y
                    if (handle.hitHandle) {
                        handle.hitHandle.translation.x = vertex.x
                        handle.hitHandle.translation.y = vertex.y
                    }
                    pth._flagVertices = true
                    two.update()
                }

                const onUp = (): void => {
                    window.removeEventListener('mousemove', onMove)
                    window.removeEventListener('mouseup', onUp)
                    const grp = groupRef.current
                    const pth = pathRef.current
                    if (!grp || !pth) return
                    // Every point is rewritten here, not just the dragged
                    // one: rounding would snap all of an imported shape.
                    const snap = isImported(grp.elementData)
                        ? (v: number): number => v
                        : Math.round
                    const points = pth.vertices.map((vx: ShapeLike) => ({
                        x: snap(grp.translation.x + vx.x),
                        y: snap(grp.translation.y + vx.y),
                    }))
                    const geometry =
                        readGeometry(grp.elementData)?.type === 'Polygon'
                            ? polygonGeometry(points)
                            : lineGeometry(points)
                    const patch = setGeometry(grp.elementData, geometry)
                    grp.elementData = { ...grp.elementData, ...patch }
                    repaintAreaFill(two, grp, pth)
                    persistRef.current?.(idRef.current, patch)
                }

                window.addEventListener('mousemove', onMove)
                window.addEventListener('mouseup', onUp)
            }

            el.addEventListener('mousedown', onMouseDown)
            cleanups.push(() =>
                el.removeEventListener('mousedown', onMouseDown)
            )
        })
    }

    const show = (): void => {
        for (const v of path.vertices ?? []) {
            handles.push(makeHandle(two, group, v.x, v.y))
        }
        detachHandleScale = attachHandleCounterScale(
            handles.flatMap((handle) => [handle, handle.hitHandle]),
            two,
            currentScale()
        )
        const shown = handles[0]
        scheduleRender(two, () => {
            if (visible && handles[0] === shown) wireHandles()
        })
    }

    const hide = (): void => {
        detachHandleScale?.()
        detachHandleScale = null
        cleanups.forEach((fn) => fn())
        cleanups = []
        group.remove(handles.flatMap((handle) => [handle, handle.hitHandle]))
        handles.length = 0
    }

    return {
        handles,
        setVisible(next: boolean): void {
            if (next === visible) return
            visible = next
            if (next) {
                show()
            } else {
                hide()
                scheduleRender(two)
            }
        },
        destroy(): void {
            detachHitBand()
            if (visible) hide()
            visible = false
        },
    }
}

function makeHandle(
    two: ShapeLike,
    group: ShapeLike,
    x: number,
    y: number
): ShapeLike {
    const handle = two.makeCircle(x, y, selectionHandleRadiusPx())
    handle.fill = SELECTION_HANDLE_FILL
    handle.stroke = HANDLE_STROKE
    handle.linewidth = SELECTION_HANDLE_LINEWIDTH_PX
    group.add(handle)

    const hit = two.makeCircle(x, y, selectionHandleHitRadiusPx())
    hit.fill = 'transparent'
    hit.noStroke()
    group.add(hit)
    handle.hitHandle = hit
    return handle
}

function attachHitBand(
    two: ShapeLike,
    path: ShapeLike,
    hitBandPx: number,
    currentScale: () => number
): () => void {
    let cancelled = false
    let observer: MutationObserver | null = null
    let detachScale: (() => void) | null = null

    scheduleRender(two, () => {
        if (cancelled) return
        const pathEl = document.getElementById(path.id)
        if (!pathEl) return
        pathEl.style.cursor = 'move'

        const hitEl = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'path'
        )
        hitEl.setAttribute('stroke', 'transparent')
        hitEl.setAttribute('fill', 'none')
        hitEl.setAttribute('pointer-events', 'stroke')
        hitEl.setAttribute('stroke-linecap', 'round')
        hitEl.setAttribute('stroke-linejoin', 'round')
        hitEl.style.cursor = 'move'
        const syncD = (): void => {
            const d = pathEl.getAttribute('d')
            if (d) hitEl.setAttribute('d', d)
        }
        syncD()
        pathEl.parentNode?.insertBefore(hitEl, pathEl)
        observer = new MutationObserver(syncD)
        observer.observe(pathEl, { attributes: true, attributeFilter: ['d'] })
        detachScale = attachStrokeCounterScale(
            (w) => hitEl.setAttribute('stroke-width', String(w)),
            hitBandPx,
            two,
            currentScale()
        )
    })

    return (): void => {
        cancelled = true
        observer?.disconnect()
        detachScale?.()
    }
}

export function applyRevertedVertices(
    two: ShapeLike,
    group: ShapeLike,
    path: ShapeLike,
    handles: ShapeLike[],
    metadata: ComponentMetadata | null | undefined
): void {
    if (!group || !path) return
    const geometry = readGeometry({ metadata })
    if (isMultiRing(geometry)) {
        rewriteRingPath(
            path,
            geometryRings(geometry),
            group.translation.x,
            group.translation.y,
            group.elementData?.componentType === 'area'
        )
        repaintAreaFill(two, group, path)
        two.update()
        return
    }
    const positions = geometryPositions(geometry)
    if (positions.length === 0) return
    path.vertices.forEach((vx: ShapeLike, i: number) => {
        const v = positions[i]
        if (!v) return
        vx.x = v[0] - group.translation.x
        vx.y = v[1] - group.translation.y
    })
    handles.forEach((handle: ShapeLike, i: number) => {
        const vx = path.vertices[i]
        if (!vx) return
        handle.translation.x = vx.x
        handle.translation.y = vx.y
        if (handle.hitHandle) {
            handle.hitHandle.translation.x = vx.x
            handle.hitHandle.translation.y = vx.y
        }
    })
    path._flagVertices = true
    repaintAreaFill(two, group, path)
    two.update()
}

function repaintAreaFill(
    two: ShapeLike,
    group: ShapeLike,
    path: ShapeLike
): void {
    const data = group?.elementData
    if (data?.componentType !== 'area' || !path) return
    path.fill = areaFillFor(two, data.stroke, data.fillType, data)
}
