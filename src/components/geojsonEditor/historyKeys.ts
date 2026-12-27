import type { KeyboardEvent } from 'react'

export function historyKeyAction(e: KeyboardEvent): 'undo' | 'redo' | null {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return null
    const key = e.key.toLowerCase()
    if (key === 'z') return e.shiftKey ? 'redo' : 'undo'
    if (key === 'y' && e.ctrlKey && !e.shiftKey) return 'redo'
    return null
}
