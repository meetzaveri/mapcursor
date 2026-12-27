import { useEffect, useLayoutEffect, useRef } from 'react'
import type { ReactElement } from 'react'
import { lngLatToSurface, nearestCopyOffset } from '../../baseTypes/mercator'
import type { MapAnchor } from '../../baseTypes/types'
import {
    POINT_BORDER_COLOR,
    POINT_BORDER_WIDTH,
    POINT_COLOR,
    POINT_RADIUS,
} from '../../constants/misc'
import type { ActivePlaceMarker } from '../../types/placeMarker'
import type { CameraFeed } from '../../utils/cameraFeed'
import PlaceOutline from './placeOutline'
import './placeMarker.css'

const CLICK_SLOP_PX = 5

interface PlaceMarkerProps {
    marker: ActivePlaceMarker
    feed: CameraFeed
    readAnchor: () => MapAnchor | null
    canAdd: boolean
    onAddPoint: () => void
    onAddArea: () => void
    onDismiss: () => void
}

const PlaceMarker = ({
    marker,
    feed,
    readAnchor,
    canAdd,
    onAddPoint,
    onAddArea,
    onDismiss,
}: PlaceMarkerProps): ReactElement => {
    const rootRef = useRef<HTMLDivElement | null>(null)
    const pointRef = useRef<HTMLSpanElement | null>(null)
    const addRef = useRef<HTMLButtonElement | null>(null)

    useLayoutEffect(() => {
        const place = (): void => {
            const el = rootRef.current
            const anchor = readAnchor()
            const camera = feed.last()
            if (!el) return
            if (!anchor || !camera) {
                el.style.visibility = 'hidden'
                return
            }
            const { x, y } = lngLatToSurface(marker.lngLat, anchor)
            const left = x + nearestCopyOffset(x, camera, anchor)
            el.style.visibility = 'visible'
            el.style.transform = `translate3d(${left * camera.scale + camera.tx}px, ${y * camera.scale + camera.ty}px, 0)`
        }
        place()
        return feed.subscribe(place)
    }, [marker, feed, readAnchor])

    useEffect(() => {
        let down: { x: number; y: number } | null = null
        const isKept = (target: EventTarget | null): boolean =>
            target instanceof Node &&
            Boolean(
                pointRef.current?.contains(target) ||
                addRef.current?.contains(target)
            )
        const onDown = (e: PointerEvent): void => {
            down = isKept(e.target) ? null : { x: e.clientX, y: e.clientY }
        }
        const onUp = (e: PointerEvent): void => {
            if (!down) return
            const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
            down = null
            if (moved <= CLICK_SLOP_PX && !isKept(e.target)) onDismiss()
        }
        const onKey = (e: KeyboardEvent): void => {
            if (e.key === 'Escape') onDismiss()
        }
        window.addEventListener('pointerdown', onDown, true)
        window.addEventListener('pointerup', onUp, true)
        window.addEventListener('keydown', onKey)
        return (): void => {
            window.removeEventListener('pointerdown', onDown, true)
            window.removeEventListener('pointerup', onUp, true)
            window.removeEventListener('keydown', onKey)
        }
    }, [onDismiss])

    const size = (POINT_RADIUS + POINT_BORDER_WIDTH) * 2
    const { area } = marker

    return (
        <>
            {area && (
                <PlaceOutline
                    outline={area.outline}
                    lngLat={marker.lngLat}
                    feed={feed}
                    readAnchor={readAnchor}
                />
            )}
            <div
                ref={rootRef}
                className="mc-place-marker"
                data-testid="place-marker"
            >
                {!area && (
                    <span
                        ref={pointRef}
                        className="mc-place-marker__point"
                        style={{
                            left: -size / 2,
                            top: -size / 2,
                            width: size,
                            height: size,
                            background: POINT_COLOR,
                            border: `${POINT_BORDER_WIDTH}px solid ${POINT_BORDER_COLOR}`,
                        }}
                    />
                )}
                <div
                    className="mc-place-marker__chip flex items-center gap-1.5 pl-2.5 pr-1 py-1
                    bg-card-bg border border-border-panel rounded-card shadow-card"
                >
                    <span
                        className="max-w-[160px] tablet-landscape:max-w-[220px] truncate text-xs font-medium text-ink"
                        title={marker.name}
                    >
                        {marker.name}
                    </span>
                    {canAdd && (
                        <button
                            ref={addRef}
                            type="button"
                            onClick={area ? onAddArea : onAddPoint}
                            className="ml-1 h-9 tablet-landscape:h-7 px-2.5 tablet-landscape:px-2 rounded text-xs font-medium text-white
                            bg-accent hover:bg-accent-dark cursor-pointer
                            transition-colors duration-150"
                        >
                            {area ? '+ Add as area' : '+ Add as point'}
                        </button>
                    )}
                </div>
            </div>
        </>
    )
}

export default PlaceMarker
