import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'

import { META_INPUT_CLASS } from '../metaProperties/metaValueField'
import { NO_DATA_COLOUR } from '../../utils/classification/colourRule'
import type { ColourClassDraft } from '../../utils/classification/colourRule'

interface ColourClassRowsProps {
    kind: 'range' | 'category'
    classes: ColourClassDraft[]
    onBreak: (index: number, value: number | null) => void
    onColour: (index: number, colour: string) => void
    noDataColour: string | null
    onNoDataColour: (colour: string | null) => void
}

const fmt = (n: number | null): string =>
    n === null ? '' : n.toLocaleString(undefined, { maximumFractionDigits: 6 })

function Swatch({
    colour,
    label,
    onChange,
}: {
    colour: string
    label: string
    onChange: (c: string) => void
}): ReactElement {
    return (
        <input
            type="color"
            aria-label={`Colour for ${label}`}
            value={colour}
            onChange={(e): void => onChange(e.target.value.toUpperCase())}
            className="w-7 h-7 shrink-0 rounded cursor-pointer border border-border-card bg-transparent p-0.5"
        />
    )
}

// Typed text is kept until blur so "1e" or "-" can be passed through on
// the way to a number without the field snapping back.
function BreakInput({
    value,
    label,
    onCommit,
}: {
    value: number | null
    label: string
    onCommit: (v: number | null) => void
}): ReactElement {
    const [text, setText] = useState(String(value ?? ''))
    useEffect(() => setText(String(value ?? '')), [value])
    return (
        <input
            type="text"
            inputMode="decimal"
            aria-label={label}
            value={text}
            onChange={(e): void => setText(e.target.value)}
            onBlur={(): void => {
                const n = Number(text.trim())
                onCommit(text.trim() !== '' && Number.isFinite(n) ? n : null)
            }}
            className={`${META_INPUT_CLASS} h-7 w-24 font-mono`}
        />
    )
}

export default function ColourClassRows({
    kind,
    classes,
    onBreak,
    onColour,
    noDataColour,
    onNoDataColour,
}: ColourClassRowsProps): ReactElement {
    const last = classes.length - 1
    return (
        <div className="flex flex-col gap-1.5">
            {classes.map((c, i) => {
                const label =
                    kind === 'category' ? (c.value ?? '') : `class ${i + 1}`
                return (
                    <div
                        key={i}
                        className="flex items-center gap-2 text-xs text-ink"
                    >
                        <Swatch
                            colour={c.colour}
                            label={label}
                            onChange={(colour): void => onColour(i, colour)}
                        />
                        {kind === 'category' ? (
                            <span className="truncate">{c.value}</span>
                        ) : (
                            <div className="flex items-center gap-1.5 font-mono">
                                <span className="w-20 text-right text-ink-muted">
                                    {i === 0 ? 'below' : `${fmt(c.min)} to`}
                                </span>
                                {i === last ? (
                                    <span className="text-ink-muted">
                                        and above
                                    </span>
                                ) : (
                                    <BreakInput
                                        value={c.max}
                                        label={`Upper bound of class ${i + 1}`}
                                        onCommit={(v): void => onBreak(i, v)}
                                    />
                                )}
                            </div>
                        )}
                    </div>
                )
            })}
            <label className="flex items-center gap-2 text-xs text-ink mt-1">
                {noDataColour !== null ? (
                    <Swatch
                        colour={noDataColour}
                        label="no value"
                        onChange={onNoDataColour}
                    />
                ) : (
                    <span className="w-7 h-7 shrink-0" />
                )}
                <input
                    type="checkbox"
                    checked={noDataColour !== null}
                    onChange={(e): void =>
                        onNoDataColour(e.target.checked ? NO_DATA_COLOUR : null)
                    }
                />
                <span>
                    Colour objects with no{kind === 'category' ? ' listed' : ''}{' '}
                    value
                </span>
            </label>
        </div>
    )
}
