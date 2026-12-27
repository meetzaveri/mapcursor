import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'

import RulePreview from './rulePreview'
import RuleValueInput from './ruleValueInput'
import { META_INPUT_CLASS } from '../metaProperties/metaValueField'
import type { RuleDraftState } from './useRuleDraft'
import type { StyleValue } from '../../utils/classification/ruleStyles'

const fmt = (n: number | null): string =>
    n === null ? '' : n.toLocaleString(undefined, { maximumFractionDigits: 6 })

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
        <span className="w-16 tablet:w-20">
            <input
                type="text"
                inputMode="decimal"
                aria-label={label}
                value={text}
                onChange={(e): void => setText(e.target.value)}
                onBlur={(): void => {
                    const n = Number(text.trim())
                    onCommit(
                        text.trim() !== '' && Number.isFinite(n) ? n : null
                    )
                }}
                className={`${META_INPUT_CLASS} h-7 font-mono`}
            />
        </span>
    )
}

const Count = ({ n }: { n: number }): ReactElement => (
    <span
        title={`${n} ${n === 1 ? 'object' : 'objects'} on this map`}
        className="w-5 tablet:w-7 shrink-0 text-right leading-7 text-[11px] text-ink-muted tabular-nums"
    >
        {n}
    </span>
)

export default function RuleClassRows({
    draft: d,
}: {
    draft: RuleDraftState
}): ReactElement | null {
    const { elementType, styleKey } = d
    if (!elementType) return null
    const last = d.classes.length - 1
    const siblings: StyleValue[] = d.classes.map((c) => c.styleValue)
    if (d.fallbackValue !== null) siblings.push(d.fallbackValue)

    const preview = (value: StyleValue): ReactElement => (
        <RulePreview
            elementType={elementType}
            styleKey={styleKey}
            value={value}
            siblings={siblings}
        />
    )

    return (
        <div className="flex flex-col gap-1.5">
            {d.classes.map((c, i) => {
                const name =
                    d.kind === 'category' ? (c.value ?? '') : `class ${i + 1}`
                return (
                    <div
                        key={i}
                        data-rule-class={i}
                        className="flex flex-wrap items-start gap-2 text-xs text-ink"
                    >
                        {preview(c.styleValue)}
                        {d.kind === 'category' ? (
                            <span
                                className="flex-1 min-w-16 truncate leading-7"
                                title={name}
                            >
                                {c.value}
                            </span>
                        ) : (
                            <div className="flex-1 min-w-32 h-7 flex items-center gap-1.5 font-mono">
                                <span className="w-14 tablet:w-20 shrink-0 truncate text-right text-ink-muted">
                                    {i === 0
                                        ? 'below'
                                        : i === last
                                          ? 'from'
                                          : `${fmt(c.min)} to`}
                                </span>
                                {i === last ? (
                                    <span>{fmt(c.min)} up</span>
                                ) : (
                                    <BreakInput
                                        value={c.max}
                                        label={`Upper bound of class ${i + 1}`}
                                        onCommit={(v): void => d.setBreak(i, v)}
                                    />
                                )}
                            </div>
                        )}
                        <Count n={d.classCounts[i] ?? 0} />
                        <RuleValueInput
                            elementType={elementType}
                            styleKey={styleKey}
                            value={c.styleValue}
                            label={`Style for ${name}`}
                            onChange={(v): void => d.setStyleValue(i, v)}
                        />
                    </div>
                )
            })}
            <div className="flex flex-wrap items-start gap-2 min-h-7 mt-1 text-xs text-ink">
                {d.fallbackValue !== null ? (
                    preview(d.fallbackValue)
                ) : (
                    <span className="w-7 h-7 shrink-0" />
                )}
                <label className="flex-1 min-w-32 min-h-7 flex items-center gap-2 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={d.fallbackValue !== null}
                        onChange={(e): void =>
                            d.toggleFallback(e.target.checked)
                        }
                    />
                    Style objects with no
                    {d.kind === 'category' ? ' listed' : ''} value
                </label>
                <Count n={d.unmatchedCount} />
                {d.fallbackValue !== null && (
                    <RuleValueInput
                        elementType={elementType}
                        styleKey={styleKey}
                        value={d.fallbackValue}
                        label="Style for no value"
                        onChange={d.setFallbackValue}
                    />
                )}
            </div>
        </div>
    )
}
