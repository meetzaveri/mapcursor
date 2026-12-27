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
import { useEditorAnalytics } from './useEditorAnalytics'
import type { EditSource } from './useEditorAnalytics'

export const APPLY_DELAY_MS = 700
const MAP_SYNC_DELAY_MS = 250

export type EditorStatus = 'synced' | 'pending' | 'error'
export type HistoryAction = 'undo' | 'redo'

const BUSY_FALLBACK_MS = 1500

export interface GeoJsonEditorState {
    text: string
    status: EditorStatus
    error: string | null
    featureCount: number
    onChange: (next: string, via: EditSource) => void
    onFocus: () => void
    discardEdits: () => void
    undo: () => void
    redo: () => void
    busy: HistoryAction | null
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
    const {
        baseId,
        componentStore,
        meta,
        readMapAnchor,
        commitBatch,
        undoLastAction,
        redoLastAction,
        historyLogRef,
        bucketLogRef,
    } = useBaseContext()

    const trackOncePerOpen = useEditorAnalytics(open)
    const [text, setText] = useState('')
    const [status, setStatus] = useState<EditorStatus>('synced')
    const [error, setError] = useState<string | null>(null)
    const [featureCount, setFeatureCount] = useState(0)
    const [busy, setBusy] = useState<HistoryAction | null>(null)
    const busyTimer = useRef<number | null>(null)
    const textRef = useRef('')
    const dirtyRef = useRef(false)
    const mapTextRef = useRef('')
    const applyTimer = useRef<number | null>(null)
    const live = {
        componentStore,
        meta,
        readMapAnchor,
        commitBatch,
        baseId,
        undoLastAction,
        redoLastAction,
    }
    const latest = useRef(live)
    latest.current = live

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
            setBusy(null)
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
            trackOncePerOpen('geojson_apply_failed', { reason: 'syntax' })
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
            trackOncePerOpen('geojson_apply_failed', { reason: 'invalid' })
            return
        }
        dirtyRef.current = false
        setError(null)
        setStatus('synced')
        ctx.commitBatch(result.change.entries)
        if (result.change.entries.length > 0) {
            trackOncePerOpen('geojson_applied')
        }
        if (
            result.change.entries.length === 0 &&
            !sameJson(source, mapTextRef.current)
        ) {
            writeText(mapTextRef.current)
        }
    }, [writeText, trackOncePerOpen])

    const onChange = useCallback(
        (next: string, via: EditSource): void => {
            trackOncePerOpen('geojson_edited', { via })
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
        [apply, trackOncePerOpen]
    )

    const onFocus = useCallback(
        (): void => trackOncePerOpen('geojson_editor_focused'),
        [trackOncePerOpen]
    )

    const discardEdits = useCallback((): void => {
        if (applyTimer.current) window.clearTimeout(applyTimer.current)
        dirtyRef.current = false
        writeText(mapTextRef.current)
        setStatus('synced')
        setError(null)
    }, [writeText])

    // The text is held read-only until the map's change comes back as text;
    // the timer covers a change that does not alter the text.
    const runHistory = useCallback(
        (action: HistoryAction): void => {
            if (busy) return
            const log = action === 'undo' ? historyLogRef : bucketLogRef
            if (log.current.length === 0) return
            setBusy(action)
            if (busyTimer.current) window.clearTimeout(busyTimer.current)
            busyTimer.current = window.setTimeout(
                () => setBusy(null),
                BUSY_FALLBACK_MS
            )
            if (action === 'undo') latest.current.undoLastAction()
            else latest.current.redoLastAction()
        },
        [busy, historyLogRef, bucketLogRef]
    )

    // The textarea's own undo stack is wiped whenever the map rewrites the
    // text, so undo here is the map's undo. Typing not yet applied is
    // dropped first: it is the newest change and not in the map's history.
    const undo = useCallback((): void => {
        if (dirtyRef.current) {
            discardEdits()
            return
        }
        runHistory('undo')
    }, [discardEdits, runHistory])

    const redo = useCallback((): void => {
        if (dirtyRef.current) return
        runHistory('redo')
    }, [runHistory])

    useEffect(
        () => (): void => {
            if (applyTimer.current) window.clearTimeout(applyTimer.current)
            if (busyTimer.current) window.clearTimeout(busyTimer.current)
        },
        []
    )

    useEffect(() => {
        if (open) return
        dirtyRef.current = false
        setBusy(null)
        setStatus('synced')
        setError(null)
    }, [open])

    return {
        text,
        status,
        error,
        featureCount,
        onChange,
        onFocus,
        discardEdits,
        undo,
        redo,
        busy,
    }
}
