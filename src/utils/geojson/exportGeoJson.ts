import { downloadText } from '../downloadFile'
import { formatGeoJson, serializeBase } from './serializeGeoJson'
import type { SerializeInput } from './serializeGeoJson'

export const GEOJSON_MIME = 'application/geo+json'

// Pencil, text and image objects have no GeoJSON form and are left out;
// the caller says so before the download starts.
export function exportBaseAsGeoJson(input: SerializeInput): number {
    const fc = serializeBase(input)
    if (fc.features.length === 0) return 0
    downloadText(
        formatGeoJson(fc),
        `mapcursor-map-${Date.now()}.geojson`,
        GEOJSON_MIME
    )
    return fc.features.length
}
