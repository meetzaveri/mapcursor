import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'

import { META_INPUT_CLASS } from '../metaProperties/metaValueField'
import IconPicker from '../utils/iconPicker'
import { AREA_FILL_TYPES } from '../../utils/areaFill'
import { parseStyleValue } from '../../utils/classification/ruleStyles'
import type {
    RuleStyleKey,
    StyleValue,
} from '../../utils/classification/ruleStyles'
import type { LegendPresetType } from '../../types/legend'

interface RuleValueInputProps {
    elementType: LegendPresetType
    styleKey: RuleStyleKey
    value: StyleValue
    label: string
    onChange: (value: StyleValue) => void
}

const CHOICES: Partial<Record<RuleStyleKey, readonly string[]>> = {
    fillType: AREA_FILL_TYPES,
    strokeType: ['solid', 'dashed', 'dotted'],
}
const CHOICE_LABELS: Record<string, string> = {
    solid: 'Solid',
    dashed: 'Dashed',
    dotted: 'Dotted',
    hachure: 'Hatched',
    'cross-hatch': 'Cross-hatched',
}
const FRACTIONS: readonly RuleStyleKey[] = [
    'fillOpacity',
    'strokeOpacity',
    'opacity',
]

function NumberInput({
    elementType,
    styleKey,
    value,
    label,
    onChange,
}: RuleValueInputProps): ReactElement {
    const isFraction = FRACTIONS.includes(styleKey)
    const isMetres = elementType === 'circle' && styleKey === 'radius'
    const scale = isFraction ? 100 : 1
    const shown = String(Number((Number(value) * scale).toFixed(2)))
    const [text, setText] = useState(shown)
    useEffect(() => setText(shown), [shown])

    const read = (raw: string): StyleValue | null =>
        raw.trim() === ''
            ? null
            : parseStyleValue(elementType, styleKey, Number(raw) / scale)

    return (
        <span className="flex items-center gap-1">
            <span className="w-16">
                <input
                    type="text"
                    inputMode="decimal"
                    aria-label={label}
                    aria-invalid={read(text) === null || undefined}
                    value={text}
                    onChange={(e): void => {
                        setText(e.target.value)
                        const next = read(e.target.value)
                        if (next !== null) onChange(next)
                    }}
                    onBlur={(): void => setText(shown)}
                    className={`${META_INPUT_CLASS} h-7 text-right tabular-nums`}
                />
            </span>
            <span className="w-4 text-ink-muted">
                {isFraction ? '%' : isMetres ? 'm' : 'px'}
            </span>
        </span>
    )
}

export default function RuleValueInput(
    props: RuleValueInputProps
): ReactElement {
    const { styleKey, value, label, onChange } = props
    const choices = CHOICES[styleKey]
    if (choices) {
        return (
            <span className="w-32">
                <select
                    aria-label={label}
                    value={String(value)}
                    onChange={(e): void => onChange(e.target.value)}
                    className={`${META_INPUT_CLASS} h-7 cursor-pointer`}
                >
                    {choices.map((c) => (
                        <option key={c} value={c}>
                            {CHOICE_LABELS[c] ?? c}
                        </option>
                    ))}
                </select>
            </span>
        )
    }
    if (styleKey === 'icon') {
        return (
            <IconPicker
                value={value}
                label={label}
                onChange={(icon): void => {
                    if (icon) onChange(icon)
                }}
            />
        )
    }
    if (/Color$/.test(styleKey)) {
        return (
            <input
                type="color"
                aria-label={label}
                value={String(value)}
                onChange={(e): void => onChange(e.target.value.toUpperCase())}
                className="w-9 h-7 shrink-0 rounded cursor-pointer border border-border-card bg-transparent p-0.5"
            />
        )
    }
    return <NumberInput {...props} />
}
