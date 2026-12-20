import { useEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import { ROUTE_PENCIL_STROKE_EVENT } from '../constants/misc'
import { pollUntilElement } from '../utils/canvasUtils'
import { generateUUID } from '../utils/misc'
import { buildRouteRecord } from '../utils/routeRecord'
import {
    simplifyStroke,
    snapStrokeToRoads,
    strokeLengthPx,
} from '../utils/routePencil'
import type { Pt } from '../utils/roadGraph'
import type { ComponentRecord } from '../types/base'
import type { RoutePencilStrokeDetail } from '../types/routePencil'

const MIN_STROKE_PX = 12
const PENDING_PREVIEW_OPACITY = 0.45

const FAILURE_NOTICES = {
    'no-roads-loaded': 'Zoom in closer to snap routes to roads. Kept as drawn.',
    'no-match': "Couldn't follow roads along that line. Kept as drawn.",
} as const

export interface RoutePencilStyle {
    stroke: string
    linewidth: number
    strokeType: string | null
}

interface UseRoutePencilOptions {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    twoRef: MutableRefObject<any>
    baseId: string
    style: RoutePencilStyle
    addToLocalComponentStore: (
        id: string,
        type: string,
        record: ComponentRecord
    ) => void
    showCanvasNotice: (message: string) => void
}

export interface PendingRouteStroke {
    key: number
    at: Pt
}

export function useRoutePencil({
    twoRef,
    baseId,
    style,
    addToLocalComponentStore,
    showCanvasNotice,
}: UseRoutePencilOptions): PendingRouteStroke[] {
    const [pending, setPending] = useState<PendingRouteStroke[]>([])
    const keyRef = useRef(0)
    const liveRef = useRef({
        baseId,
        style,
        addToLocalComponentStore,
        showCanvasNotice,
    })
    useEffect(() => {
        liveRef.current = {
            baseId,
            style,
            addToLocalComponentStore,
            showCanvasNotice,
        }
    }, [baseId, style, addToLocalComponentStore, showCanvasNotice])

    useEffect(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const removePreview = (preview: any): void => {
            const two = twoRef.current
            if (!two || !preview) return
            two.remove(preview)
            two.update()
        }

        const convert = (
            { points, scale, preview }: RoutePencilStrokeDetail,
            key: number
        ): void => {
            const live = liveRef.current
            const outcome = snapStrokeToRoads(points, scale)
            const vertices = outcome.ok
                ? outcome.path
                : simplifyStroke(points, scale)
            if (!outcome.ok)
                live.showCanvasNotice(FAILURE_NOTICES[outcome.reason])

            const id = generateUUID()
            live.addToLocalComponentStore(
                id,
                'route',
                buildRouteRecord({
                    id,
                    baseId: live.baseId,
                    vertices,
                    ...live.style,
                })
            )
            const two = twoRef.current
            const done = (): void => removePreview(preview)
            if (two) pollUntilElement(two, id, done, { onTimeout: done })
            else done()
            setPending((list) => list.filter((p) => p.key !== key))
        }

        const onStroke = (e: Event): void => {
            const detail = (e as CustomEvent<RoutePencilStrokeDetail>).detail
            const end = detail?.points[detail.points.length - 1]
            if (!detail || !end) return
            if (strokeLengthPx(detail.points, detail.scale) < MIN_STROKE_PX) {
                removePreview(detail.preview)
                return
            }

            const key = ++keyRef.current
            setPending((list) => [...list, { key, at: end }])
            if (detail.preview) {
                detail.preview.opacity = PENDING_PREVIEW_OPACITY
                twoRef.current?.update()
            }
            requestAnimationFrame(() => {
                setTimeout(() => convert(detail, key), 0)
            })
        }

        window.addEventListener(ROUTE_PENCIL_STROKE_EVENT, onStroke)
        return (): void =>
            window.removeEventListener(ROUTE_PENCIL_STROKE_EVENT, onStroke)
    }, [twoRef])

    return pending
}
