import { useEffect, useId, useState } from 'react'
import type { ReactElement } from 'react'

interface CircleRadiusRowProps {
    meters: number
    onCommit: (meters: number) => void
}

const KM_THRESHOLD = 1000

const roundTo = (value: number, digits: number): number =>
    Number(value.toFixed(digits))

export default function CircleRadiusRow({
    meters,
    onCommit,
}: CircleRadiusRowProps): ReactElement {
    const id = useId()
    const inKm = meters >= KM_THRESHOLD
    const shown = String(inKm ? roundTo(meters / 1000, 2) : roundTo(meters, 1))
    const [text, setText] = useState(shown)

    useEffect(() => setText(shown), [shown, inKm])

    const commit = (): void => {
        const value = Number(text)
        if (text === shown) return
        if (!Number.isFinite(value) || value <= 0) {
            setText(shown)
            return
        }
        onCommit(inKm ? value * 1000 : value)
    }

    return (
        <div className="pt-3 px-2 flex items-center justify-between gap-2 text-xs text-ink-muted">
            <label htmlFor={id}>Radius</label>
            <div className="flex items-center gap-1">
                <input
                    id={id}
                    type="text"
                    inputMode="decimal"
                    value={text}
                    onChange={(e): void => setText(e.target.value)}
                    onBlur={commit}
                    onKeyDown={(e): void => {
                        e.stopPropagation()
                        if (e.key === 'Enter') commit()
                    }}
                    className="w-20 h-7 px-2 text-right tabular-nums bg-card-bg text-ink
                        border border-border-card rounded focus:outline-none focus:border-accent"
                />
                <span className="w-5">{inKm ? 'km' : 'm'}</span>
            </div>
        </div>
    )
}
