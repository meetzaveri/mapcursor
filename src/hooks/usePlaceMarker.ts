import { useCallback, useRef, useState } from 'react'
import { lngLatToSurface, makeLngLatToSurface } from '../baseTypes/mercator'
import type { MapAnchor } from '../baseTypes/types'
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
    readAnchor: () => MapAnchor | null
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
        return {
            ...lngLatToSurface(marker.lngLat, anchor),
            name: marker.name,
            outline: marker.area?.outline.map(([lng, lat]) =>
                toSurface(lng, lat)
            ),
        }
    }

    return { marker, show, dismiss, take }
}
