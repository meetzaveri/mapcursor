import type { ReactElement } from 'react'

import Tooltip from '../common/tooltip'
import PresetPreview from './presetPreview'
import { useBaseContext } from '../../views/Base/baseContext'
import { LEGEND_TYPE_LABELS } from '../../types/legend'
import { classLabel, rulePresetIds } from '../../utils/classification/evaluate'
import type { Classification } from '../../types/classification'
import type { LegendPreset } from '../../types/legend'

interface ClassificationListProps {
    rules: Classification[]
    counts: Record<string, number>
    onEdit: (rule: Classification) => void
}

export function presetIdsOwnedByRules(
    rules: readonly Classification[]
): Set<string> {
    return new Set(rules.flatMap((r) => [...rulePresetIds(r)]))
}

const ICON_BUTTON = `w-6 h-6 flex items-center justify-center rounded
    text-ink-muted hover:bg-sidebar`

function ClassRow({
    preset,
    label,
    count,
}: {
    preset: LegendPreset | undefined
    label: string
    count: number
}): ReactElement {
    return (
        <li className="flex items-center gap-2 py-1 text-xs text-ink">
            {preset ? (
                <PresetPreview
                    elementType={preset.elementType}
                    preset={preset}
                    size={18}
                />
            ) : (
                <span className="w-[18px] h-[18px] rounded border border-dashed border-border-card" />
            )}
            <span className="flex-1 truncate font-mono">{label}</span>
            <span className="text-[11px] text-ink-muted tabular-nums">
                {count}
            </span>
        </li>
    )
}

export default function ClassificationList({
    rules,
    counts,
    onEdit,
}: ClassificationListProps): ReactElement | null {
    const { legendPresets, meta, removeColourRule } = useBaseContext()
    if (rules.length === 0) return null
    const presets = new Map(legendPresets.map((p) => [p.id, p]))
    const propertyName = (id: string): string =>
        meta.metaProperties.find((p) => p.id === id)?.name ?? 'Deleted property'

    return (
        <div>
            {rules.map((rule) => {
                const name = propertyName(rule.propertyId)
                return (
                    <section
                        key={rule.id}
                        data-classification-id={rule.id}
                        className="group px-2 py-2 text-left border-b border-border-panel"
                    >
                        <div className="flex items-center gap-1">
                            <div className="flex-1 min-w-0">
                                <div className="text-xs text-ink truncate">
                                    {name}
                                </div>
                                <div className="text-[11px] text-ink-muted">
                                    {LEGEND_TYPE_LABELS[rule.elementType]} ·
                                    coloured by property
                                </div>
                            </div>
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                                <Tooltip label="Edit rule" placement="left">
                                    <button
                                        type="button"
                                        aria-label={`Edit colour rule for ${name}`}
                                        onClick={(): void => onEdit(rule)}
                                        className={ICON_BUTTON}
                                    >
                                        <svg
                                            width="12"
                                            height="12"
                                            viewBox="0 0 16 16"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.6"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        >
                                            <path d="M11.5 2.5l2 2L6 12l-3 1 1-3z" />
                                        </svg>
                                    </button>
                                </Tooltip>
                                <Tooltip
                                    label="Remove rule (colours stay)"
                                    placement="left"
                                >
                                    <button
                                        type="button"
                                        aria-label={`Remove colour rule for ${name}`}
                                        onClick={(): void =>
                                            void removeColourRule(rule.id)
                                        }
                                        className={ICON_BUTTON}
                                    >
                                        <svg
                                            width="12"
                                            height="12"
                                            viewBox="0 0 16 16"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.6"
                                            strokeLinecap="round"
                                        >
                                            <path d="M3 4h10M6.5 4V2.5h3V4M5 4l.5 9h5l.5-9" />
                                        </svg>
                                    </button>
                                </Tooltip>
                            </div>
                        </div>
                        <ul className="mt-1">
                            {rule.classes.map((c) => (
                                <ClassRow
                                    key={c.id}
                                    preset={
                                        c.presetId
                                            ? presets.get(c.presetId)
                                            : undefined
                                    }
                                    label={classLabel(rule.kind, c)}
                                    count={
                                        c.presetId
                                            ? (counts[c.presetId] ?? 0)
                                            : 0
                                    }
                                />
                            ))}
                            {rule.fallbackPresetId && (
                                <ClassRow
                                    preset={presets.get(rule.fallbackPresetId)}
                                    label="No value"
                                    count={counts[rule.fallbackPresetId] ?? 0}
                                />
                            )}
                        </ul>
                    </section>
                )
            })}
        </div>
    )
}
