import type { ReactElement } from 'react'

import UndoIcon from '../../assets/undo_amber.svg?react'
import RedoIcon from '../../assets/redo.svg?react'
import type { HistoryAction } from './useGeoJsonEditor'

export default function HistoryBusyOverlay({
    action,
}: {
    action: HistoryAction
}): ReactElement {
    const Icon = action === 'undo' ? UndoIcon : RedoIcon
    const label = action === 'undo' ? 'Undoing…' : 'Redoing…'
    return (
        <div
            role="status"
            aria-label={label}
            data-testid="geojson-history-busy"
            className="absolute inset-0 flex items-center justify-center bg-card-bg/60 backdrop-blur-[2px] cursor-wait"
        >
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-card-bg border border-border-panel shadow-panel text-xs text-ink-muted">
                <Icon className="w-4 h-4 opacity-50" aria-hidden="true" />
                <span>{label}</span>
            </div>
        </div>
    )
}
