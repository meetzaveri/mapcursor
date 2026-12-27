import { useId, useState } from 'react'
import type { ReactElement } from 'react'

import Modal from '../common/modal'
import Button from '../common/button'
import { GuideLink } from './panelSection'
import RuleClassRows from './ruleClassRows'
import { META_INPUT_CLASS } from '../metaProperties/metaValueField'
import { useBaseContext } from '../../views/Base/baseContext'
import { LEGEND_PRESET_TYPES, LEGEND_TYPE_LABELS } from '../../types/legend'
import {
    RULE_STYLES,
    ruleStyleKeysFor,
} from '../../utils/classification/ruleStyles'
import type { RuleStyleKey } from '../../utils/classification/ruleStyles'
import { META_PROPERTY_TYPE_LABELS } from '../../types/metaProperty'
import { MAX_CLASS_COUNT, MIN_CLASS_COUNT, useRuleDraft } from './useRuleDraft'
import type { LegendPresetType } from '../../types/legend'

const capitalize = (text: string): string =>
    text.charAt(0).toUpperCase() + text.slice(1)

const LABEL_CLASS = 'block text-[11px] font-medium text-ink-mid mb-1'

// Mounted only while open: it counts objects on every canvas change.
export default function RuleWizard(): ReactElement | null {
    const { ruleWizard } = useBaseContext()
    return ruleWizard.open ? <RuleWizardDialog /> : null
}

function RuleWizardDialog(): ReactElement {
    const { saveRule, classifications, ruleWizard } = useBaseContext()
    const { open, ruleId, close: onClose } = ruleWizard
    const editing = classifications.find((r) => r.id === ruleId) ?? null
    const d = useRuleDraft(open, editing)
    const [saving, setSaving] = useState(false)
    const [saveError, setSaveError] = useState<string | null>(null)
    const typeId = useId()
    const propertyId = useId()
    const countId = useId()
    const styleId = useId()

    const numeric = d.kind === 'range'
    const types = LEGEND_PRESET_TYPES.filter(
        (t) => (d.typeCounts[t] ?? 0) > 0 || t === editing?.elementType
    )
    const canSave = !saving && !d.loading && d.classes.length > 0

    const handleSave = async (): Promise<void> => {
        const draft = d.toDraft()
        if (!draft) return
        setSaving(true)
        setSaveError(null)
        try {
            await saveRule(draft)
            onClose()
        } catch (_) {
            setSaveError('Could not save the rule. Try again.')
        } finally {
            setSaving(false)
        }
    }

    const body = ((): ReactElement => {
        if (types.length === 0 || d.properties.length === 0) {
            return (
                <p className="text-xs text-ink-muted">
                    Categorizing by data needs objects with meta properties.
                    Import a GeoJSON file or add a property to an object first.{' '}
                    <GuideLink slug="properties" />
                </p>
            )
        }
        return (
            <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2">
                    <div>
                        <label htmlFor={typeId} className={LABEL_CLASS}>
                            Objects
                        </label>
                        <select
                            id={typeId}
                            value={d.elementType ?? ''}
                            disabled={!!editing}
                            onChange={(e): void =>
                                d.setElementType(
                                    e.target.value as LegendPresetType
                                )
                            }
                            className={`${META_INPUT_CLASS} h-8 cursor-pointer`}
                        >
                            {types.map((t) => (
                                <option key={t} value={t}>
                                    {LEGEND_TYPE_LABELS[t]} (
                                    {d.typeCounts[t] ?? 0})
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor={styleId} className={LABEL_CLASS}>
                            Style
                        </label>
                        <select
                            id={styleId}
                            value={d.styleKey}
                            onChange={(e): void =>
                                d.setStyleKey(e.target.value as RuleStyleKey)
                            }
                            className={`${META_INPUT_CLASS} h-8 cursor-pointer`}
                        >
                            {(d.elementType
                                ? ruleStyleKeysFor(d.elementType)
                                : []
                            ).map((key) => (
                                <option key={key} value={key}>
                                    {capitalize(RULE_STYLES[key].label)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="col-span-2">
                        <label htmlFor={propertyId} className={LABEL_CLASS}>
                            Property
                        </label>
                        <select
                            id={propertyId}
                            value={d.property?.id ?? ''}
                            onChange={(e): void =>
                                d.setPropertyId(e.target.value)
                            }
                            className={`${META_INPUT_CLASS} h-8 cursor-pointer`}
                        >
                            {d.properties.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name} ·{' '}
                                    {META_PROPERTY_TYPE_LABELS[p.type]}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {numeric && (
                    <div className="flex items-center gap-2">
                        <label
                            htmlFor={countId}
                            className="text-[11px] font-medium text-ink-mid"
                        >
                            Classes
                        </label>
                        <select
                            id={countId}
                            value={d.classCount}
                            onChange={(e): void =>
                                d.setClassCount(Number(e.target.value))
                            }
                            className={`${META_INPUT_CLASS} h-7 !w-16 cursor-pointer`}
                        >
                            {Array.from(
                                {
                                    length:
                                        MAX_CLASS_COUNT - MIN_CLASS_COUNT + 1,
                                },
                                (_, i) => MIN_CLASS_COUNT + i
                            ).map((n) => (
                                <option key={n} value={n}>
                                    {n}
                                </option>
                            ))}
                        </select>
                        <span className="text-[11px] text-ink-muted">
                            Equal steps across the values. Edit any break.
                        </span>
                    </div>
                )}

                {d.loading ? (
                    <p className="text-xs text-ink-muted">Reading values…</p>
                ) : d.classes.length === 0 ? (
                    <p className="text-xs text-ink-muted">
                        No{' '}
                        {d.elementType
                            ? LEGEND_TYPE_LABELS[d.elementType].toLowerCase()
                            : ''}{' '}
                        objects have a value for “{d.property?.name}”.
                    </p>
                ) : (
                    <div className="max-h-[min(18rem,40vh)] overflow-y-auto pr-1">
                        <RuleClassRows draft={d} />
                    </div>
                )}
                <p className="text-[11px] text-ink-muted">
                    The rule styles every object with a matching value,
                    including ones added later. Remove it and each object gets
                    its own look back. <GuideLink slug="categorize-by-data" />
                    {d.styleKey === 'iconSize' &&
                        ' Only objects that have an icon show this.'}
                    {d.styleKey === 'borderColor' &&
                        ' Only objects that have a border show this.'}
                </p>
                {(d.error || saveError) && (
                    <p role="alert" className="text-xs text-red-600">
                        {d.error ?? saveError}
                    </p>
                )}
            </div>
        )
    })()

    return (
        <Modal open={open} onClose={onClose}>
            <div
                data-testid="rule-wizard"
                style={{
                    width: 'min(460px, calc(100vw - 96px))',
                }}
            >
                <h2 className="text-base font-semibold text-ink mb-3">
                    {editing ? 'Edit rule' : 'Categorize by data'}
                </h2>
                {body}
                <div className="flex justify-end gap-2 mt-4">
                    <Button intent="secondary" size="small" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        intent="primary"
                        size="small"
                        disabled={!canSave}
                        loading={saving}
                        onClick={
                            canSave ? (): void => void handleSave() : undefined
                        }
                    >
                        {editing ? 'Save rule' : 'Add rule'}
                    </Button>
                </div>
            </div>
        </Modal>
    )
}
