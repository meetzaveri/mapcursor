import { useRef } from 'react'
import HistoryBusyOverlay from './historyBusyOverlay'
import { historyKeyAction } from './historyKeys'
import type { ReactElement } from 'react'

import { GEOJSON_EDITOR_ID } from '../../utils/canvasChrome'
import { RIGHT_MARGIN } from '../../hooks/useTopRightOffset'
import { LEGEND_PANEL_TOP } from '../legend/legendPanel'
import { editSourceOf } from './useEditorAnalytics'
import { useGeoJsonEditor } from './useGeoJsonEditor'
import type { EditorStatus } from './useGeoJsonEditor'

export const GEOJSON_EDITOR_WIDTH = 420

interface GeoJsonEditorPaneProps {
    open: boolean
    onClose: () => void
}

const STATUS_LABEL: Record<EditorStatus, string> = {
    synced: 'In sync with the map',
    pending: 'Editing…',
    error: 'Not applied',
}

const STATUS_DOT: Record<EditorStatus, string> = {
    synced: 'bg-greens-g400',
    pending: 'bg-ink-muted',
    error: 'bg-reds-r400',
}

export default function GeoJsonEditorPane({
    open,
    onClose,
}: GeoJsonEditorPaneProps): ReactElement | null {
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const editor = useGeoJsonEditor(open, textareaRef)
    if (!open) return null

    return (
        <aside
            id={GEOJSON_EDITOR_ID}
            data-testid="geojson-editor"
            aria-label="GeoJSON editor"
            className="fixed bottom-2.5 flex flex-col overflow-hidden bg-card-bg border border-border-panel rounded-card shadow-panel"
            style={{
                top: `${LEGEND_PANEL_TOP}px`,
                right: `${RIGHT_MARGIN}px`,
                width: `${GEOJSON_EDITOR_WIDTH}px`,
                zIndex: 30,
            }}
        >
            <header className="flex items-center gap-2 px-3 h-11 border-b border-border-panel">
                <h2 className="text-sm font-semibold text-ink">GeoJSON</h2>
                <span
                    role="status"
                    className="flex items-center gap-1.5 text-[11px] text-ink-muted"
                >
                    <span
                        className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[editor.status]}`}
                    />
                    {STATUS_LABEL[editor.status]}
                </span>
                <button
                    type="button"
                    aria-label="Close GeoJSON editor"
                    onClick={onClose}
                    className="ml-auto w-7 h-7 flex items-center justify-center rounded text-ink-muted hover:bg-sidebar"
                >
                    <svg
                        width="12"
                        height="12"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                    >
                        <path d="M3 3l10 10M13 3L3 13" />
                    </svg>
                </button>
            </header>

            {editor.error && (
                <div
                    role="alert"
                    className="flex items-start gap-2 px-3 py-2 text-xs text-ink bg-reds-r400/10 border-b border-border-panel"
                >
                    <span className="flex-1">
                        {editor.error} The map keeps its last valid state.
                    </span>
                    <button
                        type="button"
                        onClick={editor.discardEdits}
                        className="shrink-0 text-accent-dark hover:underline"
                    >
                        Discard my edits
                    </button>
                </div>
            )}

            <div className="relative flex-1 min-h-0 flex">
                <textarea
                    ref={textareaRef}
                    readOnly={editor.busy !== null}
                    aria-busy={editor.busy !== null}
                    aria-label="GeoJSON"
                    value={editor.text}
                    onFocus={editor.onFocus}
                    onChange={(e): void =>
                        editor.onChange(
                            e.target.value,
                            editSourceOf(e.nativeEvent)
                        )
                    }
                    onKeyDown={(e): void => {
                        const action = historyKeyAction(e)
                        if (!action) return
                        e.preventDefault()
                        e.stopPropagation()
                        if (editor.busy) return
                        if (action === 'undo') editor.undo()
                        else editor.redo()
                    }}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    wrap="off"
                    className="flex-1 min-h-0 w-full resize-none p-3 font-mono text-xs leading-5 text-ink bg-card-bg focus:outline-none"
                />
                {editor.busy && <HistoryBusyOverlay action={editor.busy} />}
            </div>

            <footer className="px-3 py-2 text-[11px] text-ink-muted border-t border-border-panel">
                {editor.featureCount} feature
                {editor.featureCount === 1 ? '' : 's'}. Pencil, text and image
                objects aren&apos;t listed.
            </footer>
        </aside>
    )
}
