import { useLayoutEffect, useRef } from 'react'
import type { ReactElement } from 'react'
import {
    lngLatToSurface,
    makeLngLatToSurface,
    nearestCopyOffset,
} from '../../baseTypes/mercator'
import type { MapAnchor } from '../../baseTypes/types'
import type { CameraFeed } from '../../utils/cameraFeed'
import type { LngLat } from '../../utils/placeOutline'
import { PLACE_AREA_STYLE } from '../../utils/placeAreaRecord'

interface PlaceOutlineProps {
    outline: LngLat[]
    // The marker's own position, so chip and outline pick the same world copy.
    lngLat: [number, number]
    feed: CameraFeed
    readAnchor: () => MapAnchor | null
}

const PlaceOutline = ({
    outline,
    lngLat,
    feed,
    readAnchor,
}: PlaceOutlineProps): ReactElement => {
    const pathRef = useRef<SVGPathElement | null>(null)

    useLayoutEffect(() => {
        let cachedFor: MapAnchor | null = null
        let surface: { x: number; y: number }[] = []
        const draw = (): void => {
            const path = pathRef.current
            const anchor = readAnchor()
            const camera = feed.last()
            if (!path) return
            if (!anchor || !camera) {
                path.setAttribute('d', '')
                return
            }
            if (
                !cachedFor ||
                cachedFor.zoom !== anchor.zoom ||
                cachedFor.lngLat[0] !== anchor.lngLat[0] ||
                cachedFor.lngLat[1] !== anchor.lngLat[1]
            ) {
                const toSurface = makeLngLatToSurface(anchor)
                surface = outline.map(([lng, lat]) => toSurface(lng, lat))
                cachedFor = anchor
            }
            const { scale, tx, ty } = camera
            const offset = nearestCopyOffset(
                lngLatToSurface(lngLat, anchor).x,
                camera,
                anchor
            )
            const d = surface
                .map(
                    ({ x, y }, i) =>
                        `${i === 0 ? 'M' : 'L'}${((x + offset) * scale + tx).toFixed(1)} ${(y * scale + ty).toFixed(1)}`
                )
                .join('')
            path.setAttribute('d', `${d}Z`)
        }
        draw()
        return feed.subscribe(draw)
    }, [outline, lngLat, feed, readAnchor])

    return (
        <svg className="mc-place-outline" aria-hidden="true">
            <path
                ref={pathRef}
                stroke={PLACE_AREA_STYLE.stroke}
                strokeWidth={PLACE_AREA_STYLE.linewidth}
                strokeDasharray="4"
                strokeLinejoin="round"
                fill={PLACE_AREA_STYLE.stroke}
                fillOpacity={PLACE_AREA_STYLE.opacity}
            />
        </svg>
    )
}

export default PlaceOutline
