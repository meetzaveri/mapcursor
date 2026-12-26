import type { GeoJsonParseResult, ImportedObjectType } from './parseGeoJson'

export interface GeoJsonSummary {
    counts: Record<ImportedObjectType, number>
    propertyNames: string[]
    skipped: number
}

export function summarizeGeoJson(result: GeoJsonParseResult): GeoJsonSummary {
    const counts: Record<ImportedObjectType, number> = { point: 0, route: 0, area: 0 }
    const names = new Set<string>()
    result.features.forEach(({ componentType, properties }) => {
        counts[componentType]++
        Object.entries(properties).forEach(([key, value]) => {
            if (value !== null && value !== undefined && key.trim()) names.add(key)
        })
    })
    const skipped = Object.values(result.skipped).reduce((a, b) => a + b, 0)
    return { counts, propertyNames: [...names], skipped }
}
