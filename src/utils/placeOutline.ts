export type LngLat = [number, number]

export interface LngLatBounds {
    west: number
    south: number
    east: number
    north: number
}

const OUTLINED_KINDS: ReadonlySet<string> = new Set([
    'state_district',
    'district',
    'subdistrict',
    'county',
    'state',
])

const MAX_OUTLINE_VERTICES = 600

export function isOutlinedKind(addresstype: string | undefined): boolean {
    return addresstype !== undefined && OUTLINED_KINDS.has(addresstype)
}

export function parseBoundingBox(raw: unknown): LngLatBounds | undefined {
    if (!Array.isArray(raw) || raw.length !== 4) return undefined
    const [south, north, west, east] = raw.map(Number)
    if (
        south === undefined ||
        north === undefined ||
        west === undefined ||
        east === undefined ||
        ![south, north, west, east].every(Number.isFinite)
    )
        return undefined
    if (north <= south || east <= west) return undefined
    return { west, south, east, north }
}

export function parseOutline(raw: unknown): LngLat[] | undefined {
    const rings = outerRings(raw)
    let best: LngLat[] | undefined
    let bestArea = 0
    rings.forEach((ring) => {
        const area = Math.abs(ringArea(ring))
        if (area > bestArea) {
            best = ring
            bestArea = area
        }
    })
    return best ? capVertices(openRing(best)) : undefined
}

function outerRings(raw: unknown): LngLat[][] {
    if (!raw || typeof raw !== 'object') return []
    const { type, coordinates } = raw as {
        type?: unknown
        coordinates?: unknown
    }
    if (!Array.isArray(coordinates)) return []
    const polygons: unknown[] =
        type === 'Polygon'
            ? [coordinates]
            : type === 'MultiPolygon'
              ? coordinates
              : []
    return polygons.flatMap((polygon) => {
        const ring = Array.isArray(polygon) ? toRing(polygon[0]) : undefined
        return ring ? [ring] : []
    })
}

function toRing(raw: unknown): LngLat[] | undefined {
    if (!Array.isArray(raw)) return undefined
    const ring: LngLat[] = []
    for (const pos of raw) {
        if (!Array.isArray(pos)) return undefined
        const lng = Number(pos[0])
        const lat = Number(pos[1])
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) return undefined
        ring.push([lng, lat])
    }
    return ring.length >= 4 ? ring : undefined
}

function ringArea(ring: readonly LngLat[]): number {
    let sum = 0
    for (let i = 0; i < ring.length; i++) {
        const a = ring[i]
        const b = ring[(i + 1) % ring.length]
        if (a && b) sum += a[0] * b[1] - b[0] * a[1]
    }
    return sum / 2
}

function openRing(ring: LngLat[]): LngLat[] {
    const first = ring[0]
    const last = ring[ring.length - 1]
    if (first && last && first[0] === last[0] && first[1] === last[1]) {
        return ring.slice(0, -1)
    }
    return ring
}

function capVertices(ring: LngLat[]): LngLat[] {
    if (ring.length <= MAX_OUTLINE_VERTICES) return ring
    const step = ring.length / MAX_OUTLINE_VERTICES
    return Array.from(
        { length: MAX_OUTLINE_VERTICES },
        (_, i) => ring[Math.floor(i * step)] as LngLat
    )
}
