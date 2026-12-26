import { useCallback, useEffect, useRef, useState } from 'react'

import { useBaseContext } from '../../views/Base/baseContext'
import { diffGeoJson } from '../../utils/geojson/diffGeoJson'
import {
    formatGeoJson,
    serializeBase,
    stableStringify,
} from '../../utils/geojson/serializeGeoJson'
import { generateUUID } from '../../utils/misc'
import { describeJsonError } from './jsonError'

export const APPLY_DELAY_MS = 700
const MAP_SYNC_DELAY_MS = 250

export type EditorStatus = 'synced' | 'pending' | 'error'

export interface GeoJsonEditorState {
    text: string
    status: EditorStatus
    error: string | null
    featureCount: number
    onChange: (next: string) => void
    discardEdits: () => void
}

const sameJson = (a: string, b: string): boolean => {
    try {
        return stableStringify(JSON.parse(a)) === stableStringify(JSON.parse(b))
    } catch (_) {
        return false
    }
}

// Two-way: the map rewrites the text unless the text holds edits that have
// not been applied yet, and valid text applies to the map after a pause.
export function useGeoJsonEditor(
    open: boolean,
    textareaRef: React.RefObject<HTMLTextAreaElement | null>
): GeoJsonEditorState {
    const { baseId, componentStore, meta, readMapAnchor, commitBatch } =
        useBaseContext()

    const [text, setText] = useState('')
    const [status, setStatus] = useState<EditorStatus>('synced')
    const [error, setError] = useState<string | null>(null)
    const [featureCount, setFeatureCount] = useState(0)
    const textRef = useRef('')
    const dirtyRef = useRef(false)
    const mapTextRef = useRef('')
    const applyTimer = useRef<number | null>(null)
    const latest = useRef({
        componentStore,
        meta,
        readMapAnchor,
        commitBatch,
        baseId,
    })
    latest.current = {
        componentStore,
        meta,
        readMapAnchor,
        commitBatch,
        baseId,
    }

    const writeText = useCallback(
        (next: string): void => {
            const el = textareaRef.current
            const caret = el
                ? [el.selectionStart, el.selectionEnd, el.scrollTop]
                : null
            textRef.current = next
            setText(next)
            if (el && caret && document.activeElement === el) {
                requestAnimationFrame(() => {
                    el.setSelectionRange(caret[0]!, caret[1]!)
                    el.scrollTop = caret[2]!
                })
            }
        },
        [textareaRef]
    )

    useEffect(() => {
        if (!open) return
        let cancelled = false
        const timer = window.setTimeout(async () => {
            const anchor = readMapAnchor()
            if (!anchor) return
            const set = await meta.exportSet().catch(() => null)
            if (cancelled || !set) return
            const fc = serializeBase({
                components: componentStore,
                anchor,
                metaProperties: set.properties,
                metaValues: set.values,
            })
            const next = formatGeoJson(fc)
            mapTextRef.current = next
            if (dirtyRef.current) return
            setFeatureCount(fc.features.length)
            if (!sameJson(next, textRef.current)) writeText(next)
            setStatus('synced')
            setError(null)
        }, MAP_SYNC_DELAY_MS)
        return (): void => {
            cancelled = true
            window.clearTimeout(timer)
        }
        // meta.exportSet reads the latest values; valuesVersion says when.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        open,
        componentStore,
        meta.valuesVersion,
        meta.metaProperties,
        writeText,
    ])

    const apply = useCallback(async (): Promise<void> => {
        const source = textRef.current
        let raw: unknown
        try {
            raw = JSON.parse(source)
        } catch (e) {
            setStatus('error')
            setError(describeJsonError(e, source))
            return
        }
        const ctx = latest.current
        const anchor = ctx.readMapAnchor()
        if (!anchor) return
        const set = await ctx.meta.exportSet()
        if (textRef.current !== source) return
        const result = diffGeoJson({
            raw,
            components: ctx.componentStore,
            anchor,
            metaProperties: set.properties,
            metaValues: set.values,
            baseId: ctx.baseId,
            userId: localStorage.getItem('userId'),
            newId: generateUUID,
        })
        if (!result.ok) {
            setStatus('error')
            setError(result.error)
            return
        }
        dirtyRef.current = false
        setError(null)
        setStatus('synced')
        ctx.commitBatch(result.change.entries)
        if (
            result.change.entries.length === 0 &&
            !sameJson(source, mapTextRef.current)
        ) {
            writeText(mapTextRef.current)
        }
    }, [writeText])

    const onChange = useCallback(
        (next: string): void => {
            textRef.current = next
            setText(next)
            dirtyRef.current = true
            setStatus('pending')
            if (applyTimer.current) window.clearTimeout(applyTimer.current)
            applyTimer.current = window.setTimeout(
                () => void apply(),
                APPLY_DELAY_MS
            )
        },
        [apply]
    )

    const discardEdits = useCallback((): void => {
        if (applyTimer.current) window.clearTimeout(applyTimer.current)
        dirtyRef.current = false
        writeText(mapTextRef.current)
        setStatus('synced')
        setError(null)
    }, [writeText])

    useEffect(
        () => (): void => {
            if (applyTimer.current) window.clearTimeout(applyTimer.current)
        },
        []
    )

    useEffect(() => {
        if (open) return
        dirtyRef.current = false
        setStatus('synced')
        setError(null)
    }, [open])

    return { text, status, error, featureCount, onChange, discardEdits }
}
