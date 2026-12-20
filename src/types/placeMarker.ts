import type { PlaceArea } from '../utils/placeSearch'

export interface PlaceMarkerInfo {
    name: string
    area?: PlaceArea
}

export interface ActivePlaceMarker extends PlaceMarkerInfo {
    key: number
    lngLat: [number, number]
}
