export interface PlaceMarkerInfo {
    name: string
    countryCode?: string
}

export interface ActivePlaceMarker extends PlaceMarkerInfo {
    key: number
    lngLat: [number, number]
}
