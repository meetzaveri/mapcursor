import { MAP_ZOOM_LIMITS } from './zoomLimits'
import type { MapAnchor } from './types'

const TILE_SIZE = 512

function project(
    lngLat: [number, number],
    zoom: number
): { x: number; y: number } {
    const worldSize = TILE_SIZE * Math.pow(2, zoom)
    const [lng, lat] = lngLat
    const clampedLat = Math.max(-85.051129, Math.min(85.051129, lat))
    const sinLat = Math.sin((clampedLat * Math.PI) / 180)
    return {
        x: worldSize * (lng / 360 + 0.5),
        y:
            worldSize *
            (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)),
    }
}

export function worldWidthOf(anchor: MapAnchor): number {
    return TILE_SIZE * Math.pow(2, anchor.zoom)
}

// A longitude appears once per copy of the world. Returns what to add to x to
// get the copy nearest the middle of the screen.
export function nearestCopyOffset(
    x: number,
    camera: { scale: number; tx: number },
    anchor: MapAnchor
): number {
    const worldWidth = worldWidthOf(anchor)
    const centre = (window.innerWidth / 2 - camera.tx) / camera.scale
    return Math.round((centre - x) / worldWidth) * worldWidth
}

export function lngLatToSurface(
    lngLat: [number, number],
    anchor: MapAnchor
): { x: number; y: number } {
    const target = project(lngLat, anchor.zoom)
    const origin = project(anchor.lngLat, anchor.zoom)
    return { x: target.x - origin.x, y: target.y - origin.y }
}

export function surfaceToLngLat(
    point: { x: number; y: number },
    anchor: MapAnchor
): [number, number] {
    const worldSize = TILE_SIZE * Math.pow(2, anchor.zoom)
    const origin = project(anchor.lngLat, anchor.zoom)
    const x = origin.x + point.x
    const y = origin.y + point.y

    const rawLng = (x / worldSize - 0.5) * 360
    const lng = ((((rawLng + 180) % 360) + 360) % 360) - 180
    const lat =
        (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / worldSize))) * 180) /
        Math.PI
    return [lng, lat]
}

export function mapZoomForScale(scale: number, anchor: MapAnchor): number {
    return anchor.zoom + Math.log2(scale)
}

export function scaleForMapZoom(mapZoom: number, anchor: MapAnchor): number {
    const raw = Math.pow(2, mapZoom - anchor.zoom)
    const { min, max } = MAP_ZOOM_LIMITS
    return Math.max(min, Math.min(max, raw))
}

export function surfaceUnitsPerMeter(anchor: MapAnchor): number {
    const lat = Math.max(-85.051129, Math.min(85.051129, anchor.lngLat[1]))
    const metersPerUnit =
        (40075016.686 * Math.cos((lat * Math.PI) / 180)) /
        (TILE_SIZE * Math.pow(2, anchor.zoom))
    return 1 / metersPerUnit
}

export function makeLngLatToSurface(
    anchor: MapAnchor
): (lng: number, lat: number) => { x: number; y: number } {
    const worldSize = TILE_SIZE * Math.pow(2, anchor.zoom)
    const origin = project(anchor.lngLat, anchor.zoom)
    return (lng: number, lat: number) => {
        const clampedLat = Math.max(-85.051129, Math.min(85.051129, lat))
        const sinLat = Math.sin((clampedLat * Math.PI) / 180)
        return {
            x: worldSize * (lng / 360 + 0.5) - origin.x,
            y:
                worldSize *
                    (0.5 -
                        Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) -
                origin.y,
        }
    }
}

export interface BoundsView {
    lngLat: [number, number]
    zoom: number
}

export function viewForBounds(
    bounds: { west: number; south: number; east: number; north: number },
    viewport: { width: number; height: number; padding: number },
    maxZoom: number
): BoundsView {
    const sw = project([bounds.west, bounds.south], 0)
    const ne = project([bounds.east, bounds.north], 0)
    const span = Math.min(
        (viewport.width - viewport.padding * 2) / Math.abs(ne.x - sw.x),
        (viewport.height - viewport.padding * 2) / Math.abs(sw.y - ne.y)
    )
    const zoom = Number.isFinite(span) && span > 0 ? Math.log2(span) : maxZoom
    const origin = project([0, 0], 0)
    const lngLat = surfaceToLngLat(
        { x: (sw.x + ne.x) / 2 - origin.x, y: (sw.y + ne.y) / 2 - origin.y },
        { lngLat: [0, 0], zoom: 0 }
    )
    return { lngLat, zoom: Math.min(zoom, maxZoom) }
}
