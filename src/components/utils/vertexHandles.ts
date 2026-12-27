import type { MutableRefObject } from 'react'
import { areaFillFor } from '../../utils/areaFill'
import { withOverlay } from '../../utils/classification/styleOverlay'
import {
    geometryPositions,
    geometryRings,
    isImported,
    isMultiRing,
    readGeometry,
    replacePositions,
    setGeometry,
} from '../../utils/geometry'
import {
    moveAnchor,
    positionAnchors,
    rewriteRingPath,
} from '../../factory/ringPath'
import type { ComponentMetadata, SurfacePosition } from '../../types/base'
import { createVertexHandleLayer } from './vertexHandleLayer'
import type { VertexHandleLayer } from './vertexHandleLayer'
import { attachHitBand } from './vertexHitBand'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShapeLike = any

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
}

export interface VertexHandles {
    setVisible(visible: boolean): void
    refresh(): void
    destroy(): void
}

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
}: VertexHandlesOptions): VertexHandles {
    let layer: VertexHandleLayer | null = null

    const detachHitBand = attachHitBand(
        two,
        path,
        () => zuiRef.current?.zui?.scale ?? two?.scene?.scale ?? 1
    )

    const commitVertices = (): void => {
        const grp = groupRef.current
        const pth = pathRef.current
        const current = readGeometry(grp?.elementData)
        if (!grp || !pth || !current) return
        // Every point is rewritten here, not just the dragged one: rounding
        // would snap all of an imported shape.
        const snap = isImported(grp.elementData)
            ? (v: number): number => v
            : Math.round
        const positions = positionAnchors(pth).map((vx): SurfacePosition => [
            snap(grp.translation.x + vx.x),
            snap(grp.translation.y + vx.y),
        ])
        const geometry = replacePositions(current, positions)
        const patch = setGeometry(grp.elementData, geometry)
        grp.elementData = { ...grp.elementData, ...patch }
        repaintAreaFill(two, grp, pth)
        persistRef.current?.(idRef.current, patch)
    }

    const onGrab = (index: number, e: MouseEvent): void => {
        e.preventDefault()
        e.stopPropagation()
        layer?.beginDrag(index)

        const onMove = (me: MouseEvent): void => {
            const z = zuiRef.current
            const grp = groupRef.current
            const pth = pathRef.current
            if (!z?.zui || !grp || !pth) return
            const vertex = positionAnchors(pth)[index]
            if (!vertex) return
            const surface = z.zui.clientToSurface(me.clientX, me.clientY)
            const x = surface.x - grp.translation.x
            const y = surface.y - grp.translation.y
            moveAnchor(pth, vertex, x, y)
            layer?.moveHandle(index, x, y)
            two.update()
        }

        const onUp = (): void => {
            window.removeEventListener('mousemove', onMove)
            window.removeEventListener('mouseup', onUp)
            commitVertices()
            layer?.endDrag()
        }

        window.addEventListener('mousemove', onMove)
        window.addEventListener('mouseup', onUp)
    }

    const setVisible = (visible: boolean): void => {
        if (visible === (layer !== null)) return
        if (visible) {
            layer = createVertexHandleLayer({
                two,
                group,
                path,
                componentId,
                onGrab,
            })
        } else {
            layer?.destroy()
            layer = null
        }
    }

    return {
        setVisible,
        refresh: () => layer?.refresh(),
        destroy(): void {
            detachHitBand()
            setVisible(false)
        },
    }
}

export function applyRevertedVertices(
    two: ShapeLike,
    group: ShapeLike,
    path: ShapeLike,
    vertexHandles: VertexHandles | null,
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
    } else {
        const positions = geometryPositions(geometry)
        if (positions.length === 0) return
        path.vertices.forEach((vx: ShapeLike, i: number) => {
            const v = positions[i]
            if (!v) return
            vx.x = v[0] - group.translation.x
            vx.y = v[1] - group.translation.y
        })
        path._flagVertices = true
    }
    vertexHandles?.refresh()
    repaintAreaFill(two, group, path)
    two.update()
}

function repaintAreaFill(
    two: ShapeLike,
    group: ShapeLike,
    path: ShapeLike
): void {
    const data = withOverlay(group?.elementData)
    if (data?.componentType !== 'area' || !path) return
    path.fill = areaFillFor(two, data.stroke, data.fillType, data)
}
