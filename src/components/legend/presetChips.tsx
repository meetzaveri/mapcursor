import { useState } from 'react'
import type { ReactElement } from 'react'

import { useBaseContext } from '../../views/Base/baseContext'
import PresetPreview from './presetPreview'
import type { LegendPreset } from '../../types/legend'
import { setArmedPreset } from '../../utils/armedLegendPreset'
import { readLegendPresetTarget } from '../../utils/legendPresetTarget'

interface ChipProps {
    label: string
    isSelected: boolean
    onClick: () => void
    preset?: LegendPreset
}

const Chip = ({
    label,
    isSelected,
    onClick,
    preset,
}: ChipProps): ReactElement => (
    <button
        type="button"
        onClick={onClick}
        aria-pressed={isSelected}
        title={label}
        className={`flex items-center gap-1 h-7 px-2 rounded-md shrink-0 cursor-pointer
            text-xs transition-colors duration-150 ${
                isSelected
                    ? 'bg-accent/10 border-2 border-accent-dark text-ink'
                    : 'border border-border-card text-ink-mid hover:bg-sidebar'
            }`}
    >
        {preset && (
            <PresetPreview
                elementType={preset.elementType}
                preset={preset}
                size={16}
            />
        )}
        <span className="max-w-32 truncate">{label}</span>
    </button>
)

export function PresetChipRow(): ReactElement | null {
    const {
        selectedComponent,
        currentElement,
        legendPresets,
        applyLegendPresetToSelection,
    } = useBaseContext()
    const [armedTick, setArmedTick] = useState(0)
    void armedTick

    const target = readLegendPresetTarget(selectedComponent, currentElement)
    if (!target) return null

    const applicable = legendPresets.filter(
        (p) => p.elementType === target.elementType
    )

    const pick = (preset: LegendPreset | null): void => {
        if (target.isArmed) {
            setArmedPreset(target.elementType, preset)
            setArmedTick((t) => t + 1)
            return
        }
        applyLegendPresetToSelection(preset)
    }

    return (
        <div className="flex items-center gap-1 overflow-x-auto">
            <Chip
                label="None"
                isSelected={target.boundId === null}
                onClick={(): void => pick(null)}
            />
            {applicable.map((preset) => (
                <Chip
                    key={preset.id}
                    label={preset.name}
                    preset={preset}
                    isSelected={target.boundId === preset.id}
                    onClick={(): void => pick(preset)}
                />
            ))}
            {applicable.length === 0 && (
                <span className="text-xs text-ink-muted px-1 shrink-0">
                    No presets for this yet
                </span>
            )}
        </div>
    )
}
