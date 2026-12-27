import { useCallback, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import {
    lngLatToSurface,
    scaleForMapZoom,
    viewForBounds,
} from '../baseTypes/mercator'
import { GROUP_COMPONENT } from '../constants/misc'
import { DEFAULT_ANCHOR_ZOOM } from '../utils/timezoneCities'
import { generateUUID } from '../utils/misc'
import { parseGeoJson } from '../utils/geojson/parseGeoJson'
import { buildGeoJsonImport } from '../utils/geojson/buildGeoJsonImport'
import { summarizeGeoJson } from '../utils/geojson/summarizeGeoJson'
import type { GeoJsonParseResult } from '../utils/geojson/parseGeoJson'
import type { GeoJsonSummary } from '../utils/geojson/summarizeGeoJson'
import type { MapAnchor } from '../baseTypes/types'
import type { ComponentStore } from '../types/base'
import type { ParsedImport } from '../utils/importBase'

const FIT_PADDING_PX = 80
const MAX_FIT_ZOOM = 16

interface UseGeoJsonImportArgs {
    baseId: string
    storeRef: MutableRefObject<ComponentStore>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    zuiRef: MutableRefObject<any>
    readAnchor: () => MapAnchor | null
    setMapAnchor: (anchor: MapAnchor) => void
    rememberLocalBaseId: () => void
    mergeImportedBase: (parsed: ParsedImport) => Promise<void>
    rejectIfWontFit: (projected: ComponentStore) => boolean
}

export interface UseGeoJsonImportResult {
    summary: GeoJsonSummary | null
    prepare: (raw: unknown) => void
    add: (onAccepted?: () => void) => Promise<boolean>
    reset: () => void
}

export function useGeoJsonImport({
    baseId,
    storeRef,
    zuiRef,
    readAnchor,
    setMapAnchor,
    rememberLocalBaseId,
    mergeImportedBase,
    rejectIfWontFit,
}: UseGeoJsonImportArgs): UseGeoJsonImportResult {
    const pendingRef = useRef<GeoJsonParseResult | null>(null)
    const [summary, setSummary] = useState<GeoJsonSummary | null>(null)

    const reset = useCallback((): void => {
        pendingRef.current = null
        setSummary(null)
    }, [])

    const prepare = useCallback((raw: unknown): void => {
        const parsed = parseGeoJson(raw)
        pendingRef.current = parsed
        setSummary(summarizeGeoJson(parsed))
    }, [])

    const add = useCallback(async (onAccepted?: () => void): Promise<boolean> => {
        const parsed = pendingRef.current
        if (!parsed) return false

        const hasContent = Object.values(storeRef.current ?? {}).some(
            (record) => record?.componentType !== GROUP_COMPONENT
        )
        const view = parsed.bounds
            ? viewForBounds(
                  parsed.bounds,
                  {
                      width: window.innerWidth,
                      height: window.innerHeight,
                      padding: FIT_PADDING_PX,
                  },
                  MAX_FIT_ZOOM
              )
            : null

        // On an empty map the anchor moves to the data. Its zoom is kept:
        // the zoom limits are scale bounds that assume the default anchor zoom.
        const current = readAnchor()
        const reanchor = !hasContent && view !== null
        const anchor: MapAnchor | null =
            reanchor && view
                ? {
                  lngLat: view.lngLat,
                  zoom: current?.zoom ?? DEFAULT_ANCHOR_ZOOM,
              }
            : current
        if (!anchor) return false

        const built = buildGeoJsonImport(parsed.features, {
            anchor,
            baseId,
            datasetId: generateUUID(),
            userId: localStorage.getItem('userId'),
            newId: generateUUID,
        })
        if (rejectIfWontFit({ ...storeRef.current, ...built.components })) {
            return false
        }

        if (reanchor) {
            setMapAnchor(anchor)
            rememberLocalBaseId()
        }
        reset()
        onAccepted?.()
        await mergeImportedBase(built)

        const zui = zuiRef.current
        if (view && zui) {
            const { x, y } = lngLatToSurface(view.lngLat, anchor)
            const scale = scaleForMapZoom(view.zoom, anchor)
            if (reanchor || !zui.flyToSurface) zui.centerOnSurface?.(x, y, scale)
            else zui.flyToSurface(x, y, scale)
        }
        return true
    }, [
        baseId,
        storeRef,
        zuiRef,
        readAnchor,
        setMapAnchor,
        rememberLocalBaseId,
        mergeImportedBase,
        rejectIfWontFit,
        reset,
    ])

    return { summary, prepare, add, reset }
}
