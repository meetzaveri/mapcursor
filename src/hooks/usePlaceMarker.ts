import { useCallback, useRef, useState } from 'react'
import {
    lngLatToSurface,
    makeLngLatToSurface,
    nearestCopyOffset,
} from '../baseTypes/mercator'
import type { MapAnchor } from '../baseTypes/types'
import type { CameraFeed } from '../utils/cameraFeed'
import type { ActivePlaceMarker, PlaceMarkerInfo } from '../types/placeMarker'

interface PlaceMarkerTarget {
    x: number
    y: number
    name: string
    outline?: { x: number; y: number }[]
}

export interface PlaceMarkerApi {
    marker: ActivePlaceMarker | null
    show: (lngLat: [number, number], info: PlaceMarkerInfo) => void
    dismiss: () => void
    take: () => PlaceMarkerTarget | null
}

export function usePlaceMarker(
    readAnchor: () => MapAnchor | null,
    feed: CameraFeed
): PlaceMarkerApi {
    const [marker, setMarker] = useState<ActivePlaceMarker | null>(null)
    const keyRef = useRef(0)

    const show = useCallback(
        (lngLat: [number, number], info: PlaceMarkerInfo): void => {
            keyRef.current += 1
            setMarker({ ...info, lngLat: [...lngLat], key: keyRef.current })
        },
        []
    )

    const dismiss = useCallback((): void => setMarker(null), [])

    const take = (): PlaceMarkerTarget | null => {
        const anchor = readAnchor()
        if (!marker || !anchor) return null
        setMarker(null)
        const toSurface = makeLngLatToSurface(anchor)
        const { x, y } = lngLatToSurface(marker.lngLat, anchor)
        const camera = feed.last()
        const offset = camera ? nearestCopyOffset(x, camera, anchor) : 0
        return {
            x: x + offset,
            y,
            name: marker.name,
            outline: marker.area?.outline.map(([lng, lat]) => {
                const p = toSurface(lng, lat)
                return { x: p.x + offset, y: p.y }
            }),
        }
    }

    return { marker, show, dismiss, take }
}
