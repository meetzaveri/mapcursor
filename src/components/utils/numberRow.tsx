import { useEffect, useId, useRef, useState } from 'react'
import type { ReactElement } from 'react'

import { MIXED } from '../../utils/groupInspect'

interface NumberRowProps {
    title: string
    value: unknown
    min: number
    max: number
    step?: number
    unit?: string
    onPreview: (value: number) => void
    onCommit: (value: number) => void
}

export default function NumberRow({
    title,
    value,
    min,
    max,
    step = 1,
    unit = 'px',
    onPreview,
    onCommit,
}: NumberRowProps): ReactElement {
    const id = useId()
    const isMixed = value === MIXED
    const current = typeof value === 'number' ? value : min
    const [draft, setDraft] = useState(current)
    // The value dragged to but not yet saved. A preview comes back as `value`,
    // so only a different value means someone else changed it.
    const pendingRef = useRef<number | null>(null)

    useEffect(() => {
        if (pendingRef.current === current) return
        pendingRef.current = null
        setDraft(current)
    }, [current, isMixed])

    const commit = (): void => {
        const pending = pendingRef.current
        if (pending === null) return
        pendingRef.current = null
        onCommit(pending)
    }

    return (
        <div className="pt-3 px-2">
            <div className="flex items-center justify-between mb-1 text-xs text-ink-muted">
                <label htmlFor={id}>{title}</label>
                <output htmlFor={id} className="tabular-nums">
                    {isMixed ? 'Mixed' : `${draft} ${unit}`}
                </output>
            </div>
            <input
                id={id}
                type="range"
                min={min}
                max={max}
                step={step}
                value={draft}
                onChange={(e): void => {
                    const next = Number(e.target.value)
                    pendingRef.current = next
                    setDraft(next)
                    onPreview(next)
                }}
                onPointerUp={commit}
                onKeyUp={commit}
                onBlur={commit}
                className="w-full h-4 cursor-pointer accent-accent-dark"
            />
        </div>
    )
}
