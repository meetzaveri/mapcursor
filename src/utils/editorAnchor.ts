import { CAMERA_CHANGED_EVENT } from '../constants/misc'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TwoLike = any

export interface ClientPoint {
    x: number
    y: number
}

export type MapPoint = (point: ClientPoint) => ClientPoint

interface EditorAnchorOptions {
    two: TwoLike
    origin: ClientPoint
    getEffScale: () => number
    onMove: (map: MapPoint, ratio: number) => void
}

const readCamera = (two: TwoLike): { s: number; tx: number; ty: number } => ({
    s: two?.scene?.scale || 1,
    tx: two?.scene?.translation?.x ?? 0,
    ty: two?.scene?.translation?.y ?? 0,
})

export function followEditorAnchor({
    two,
    origin,
    getEffScale,
    onMove,
}: EditorAnchorOptions): () => void {
    const start = readCamera(two)
    const eff0 = getEffScale() || 1
    const surface = {
        x: (origin.x - start.tx) / start.s,
        y: (origin.y - start.ty) / start.s,
    }
    let frame: number | null = null

    const relayout = (): void => {
        frame = null
        const { s, tx, ty } = readCamera(two)
        const ratio = (getEffScale() || 1) / eff0
        const next = { x: surface.x * s + tx, y: surface.y * s + ty }
        onMove(
            (p) => ({
                x: next.x + (p.x - origin.x) * ratio,
                y: next.y + (p.y - origin.y) * ratio,
            }),
            ratio
        )
    }

    const onCamera = (): void => {
        if (frame === null) frame = requestAnimationFrame(relayout)
    }
    window.addEventListener(CAMERA_CHANGED_EVENT, onCamera)
    return (): void => {
        window.removeEventListener(CAMERA_CHANGED_EVENT, onCamera)
        if (frame !== null) cancelAnimationFrame(frame)
    }
}
