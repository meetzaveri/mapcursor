import { useLayoutEffect, useRef } from 'react'
import type { ReactElement } from 'react'
import type { CameraFeed } from '../../utils/cameraFeed'
import type { Pt } from '../../utils/roadGraph'
import SpinnerWithSize from '../common/spinnerWithSize'
import './routePencilSpinner.css'

interface RoutePencilSpinnerProps {
    at: Pt
    feed: CameraFeed
}

const RoutePencilSpinner = ({
    at,
    feed,
}: RoutePencilSpinnerProps): ReactElement => {
    const rootRef = useRef<HTMLDivElement | null>(null)

    useLayoutEffect(() => {
        const place = (): void => {
            const el = rootRef.current
            const camera = feed.last()
            if (!el || !camera) return
            el.style.transform = `translate3d(${at.x * camera.scale + camera.tx}px, ${at.y * camera.scale + camera.ty}px, 0)`
        }
        place()
        return feed.subscribe(place)
    }, [at, feed])

    return (
        <div
            ref={rootRef}
            className="mc-route-pencil-spinner"
            role="status"
            aria-label="Snapping route to roads"
        >
            <span className="mc-route-pencil-spinner__bubble flex items-center justify-center bg-card-bg border border-border-panel rounded-full shadow-card text-ink">
                <SpinnerWithSize loaderSize="xs" customStyles={{ margin: 0 }} />
            </span>
        </div>
    )
}

export default RoutePencilSpinner
