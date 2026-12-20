import type { MapAnchor } from '../baseTypes/types'
import { formatPlaceKind } from '../i18n/placeKind'
import { isOutlinedKind, parseBoundingBox, parseOutline } from './placeOutline'
import type { LngLat, LngLatBounds } from './placeOutline'

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
const RESULT_LIMIT = 5

const PLACE_ZOOM = 15
const OUTLINE_SIMPLIFY_DEGREES = 0.003

export interface PlaceArea {
    outline: LngLat[]
    bounds: LngLatBounds
}

export interface PlaceResult {
    id: string
    label: string
    name: string
    countryCode?: string
    kind?: string
    anchor: MapAnchor
    area?: PlaceArea
}

interface NominatimRow {
    place_id?: number | string
    display_name?: string
    name?: string
    lat?: string
    lon?: string
    type?: string
    addresstype?: string
    address?: { country_code?: string }
    boundingbox?: unknown
    geojson?: unknown
}

function readArea(raw: NominatimRow): PlaceArea | undefined {
    if (!isOutlinedKind(raw.addresstype)) return undefined
    const outline = parseOutline(raw.geojson)
    const bounds = parseBoundingBox(raw.boundingbox)
    return outline && bounds ? { outline, bounds } : undefined
}

export async function searchPlaces(
    query: string,
    signal?: AbortSignal
): Promise<PlaceResult[]> {
    const trimmed = query.trim()
    if (!trimmed) return []

    const url = `${NOMINATIM_URL}?format=jsonv2&addressdetails=1&polygon_geojson=1&polygon_threshold=${OUTLINE_SIMPLIFY_DEGREES}&limit=${RESULT_LIMIT}&q=${encodeURIComponent(trimmed)}`

    try {
        const response = await fetch(url, { signal })
        if (!response.ok) return []
        const rows: unknown = await response.json()
        if (!Array.isArray(rows)) return []

        return rows.flatMap((raw: NominatimRow, index): PlaceResult[] => {
            const lat = Number(raw?.lat)
            const lon = Number(raw?.lon)
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return []
            const label = raw.display_name ?? `${lat}, ${lon}`
            return [
                {
                    id: String(raw.place_id ?? `${lat},${lon},${index}`),
                    label,
                    name: raw.name || label.split(',')[0]?.trim() || label,
                    countryCode: raw.address?.country_code,
                    kind: formatPlaceKind(
                        raw.addresstype ?? raw.type,
                        raw.address?.country_code
                    ),
                    anchor: { lngLat: [lon, lat], zoom: PLACE_ZOOM },
                    area: readArea(raw),
                },
            ]
        })
    } catch {
        return []
    }
}
