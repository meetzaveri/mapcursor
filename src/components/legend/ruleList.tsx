import { useRef } from 'react'
import type { ReactElement } from 'react'

import Tooltip from '../common/tooltip'
import DragGrip from '../common/dragGrip'
import RulePreview from './rulePreview'
import { useListReorder } from '../../hooks/useListReorder'
import type { GripHandlers } from '../../hooks/useListReorder'
import { useBaseContext } from '../../views/Base/baseContext'
import { LEGEND_TYPE_LABELS } from '../../types/legend'
import { classLabel } from '../../utils/classification/evaluate'
import { RULE_STYLES } from '../../utils/classification/ruleStyles'
import type { StyleValue } from '../../utils/classification/ruleStyles'
import type { Classification } from '../../types/classification'

const ICON_BUTTON = `w-6 h-6 flex items-center justify-center rounded
    text-ink-muted hover:bg-sidebar`

function ClassRow({
    rule,
    value,
    label,
    count,
}: {
    rule: Classification
    value: StyleValue | null
    label: string
    count: number
}): ReactElement {
    const siblings = [
        ...rule.classes.map((c) => c.styleValue),
        rule.fallbackValue,
    ].filter((v): v is StyleValue => v !== null)
    return (
        <li className="flex items-center gap-3 py-1 text-xs text-ink">
            {value !== null ? (
                <RulePreview
                    elementType={rule.elementType}
                    styleKey={rule.styleKey}
                    value={value}
                    siblings={siblings}
                />
            ) : (
                <span className="w-7 h-7 shrink-0 rounded border border-dashed border-border-card" />
            )}
            <span className="flex-1 truncate" title={label}>
                {label}
            </span>
            <span className="text-[11px] text-ink-muted tabular-nums">
                {count}
            </span>
        </li>
    )
}

interface RuleCardProps {
    rule: Classification
    name: string
    isDragging: boolean
    // Null when there is nothing to reorder against.
    grip: GripHandlers | null
}

function RuleCard({
    rule,
    name,
    isDragging,
    grip,
}: RuleCardProps): ReactElement {
    const { removeRule, ruleCounts, ruleWizard, canEdit } = useBaseContext()
    const style = RULE_STYLES[rule.styleKey].label
    const title = `${style} by ${name}`

    return (
        <li
            data-classification-id={rule.id}
            data-reorder-id={rule.id}
            className={`group px-2 py-2 text-left border-b border-border-panel last:border-b-0 ${
                isDragging ? 'bg-accent/10' : ''
            }`}
        >
            <div className="flex items-center gap-1">
                {grip && (
                    <DragGrip
                        label={`Reorder ${title}. Higher rules win`}
                        tabIndex={0}
                        isDragging={isDragging}
                        {...grip}
                    />
                )}
                <div className="flex-1 min-w-0">
                    <div className="text-xs text-ink truncate">{name}</div>
                    <div className="text-[11px] text-ink-muted">
                        {LEGEND_TYPE_LABELS[rule.elementType]} · {style}
                    </div>
                </div>
                {canEdit && (
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
                        <Tooltip label="Edit rule" placement="left">
                            <button
                                type="button"
                                aria-label={`Edit rule: ${title}`}
                                onClick={(): void => ruleWizard.show(rule.id)}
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
                        <Tooltip label="Remove rule" placement="left">
                            <button
                                type="button"
                                aria-label={`Remove rule: ${title}`}
                                onClick={(): void => void removeRule(rule.id)}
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
                )}
            </div>
            <ul className="mt-1">
                {rule.classes.map((c) => (
                    <ClassRow
                        key={c.id}
                        rule={rule}
                        value={c.styleValue}
                        label={classLabel(rule.kind, c)}
                        count={ruleCounts.get(c.id) ?? 0}
                    />
                ))}
                {rule.fallbackValue !== null && (
                    <ClassRow
                        rule={rule}
                        value={rule.fallbackValue}
                        label="No value"
                        count={ruleCounts.get(rule.id) ?? 0}
                    />
                )}
            </ul>
        </li>
    )
}

export default function RuleList(): ReactElement | null {
    const {
        meta,
        classifications: rules,
        reorderRules,
        canEdit,
    } = useBaseContext()
    const listRef = useRef<HTMLUListElement>(null)
    const { order, draggingId, gripHandlers } = useListReorder({
        listRef,
        saved: rules.map((r) => r.id),
        onSave: reorderRules,
    })
    if (rules.length === 0) return null
    const byId = new Map(rules.map((r) => [r.id, r]))
    const shown = order.flatMap((id) => byId.get(id) ?? [])

    return (
        <ul ref={listRef} className="max-h-[min(20rem,36vh)] overflow-y-auto">
            {shown.map((rule) => (
                <RuleCard
                    key={rule.id}
                    rule={rule}
                    name={
                        meta.metaProperties.find(
                            (p) => p.id === rule.propertyId
                        )?.name ?? 'Deleted property'
                    }
                    isDragging={draggingId === rule.id}
                    grip={
                        canEdit && shown.length > 1
                            ? gripHandlers(rule.id)
                            : null
                    }
                />
            ))}
        </ul>
    )
}
