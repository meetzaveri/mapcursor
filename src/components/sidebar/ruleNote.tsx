import type { ReactElement } from 'react'

import { useBaseContext } from '../../views/Base/baseContext'
import { isLegendPresetType } from '../../types/legend'
import { styleKeyOfProperty } from '../../utils/classification/ruleStyles'
import type { ComponentRecord } from '../../types/base'

// Under a style that a data-driven rule sets: says so, and opens the rule.
export default function RuleNote({
    record,
    property,
}: {
    record: ComponentRecord | null | undefined
    property: string
}): ReactElement | null {
    const { classifications, meta, ruleOverlays, ruleWizard } = useBaseContext()
    const type = record?.componentType
    if (!record || !isLegendPresetType(type)) return null
    const key = styleKeyOfProperty(type, property)
    const ruleId = key && ruleOverlays.get(record.id)?.ruleIds[key]
    const rule = classifications.find((r) => r.id === ruleId)
    if (!rule) return null
    const name = meta.metaProperties.find((p) => p.id === rule.propertyId)?.name
    return (
        <p
            data-rule-note={key}
            className="pt-1 px-2 text-[11px] text-ink-muted truncate"
        >
            Set by{' '}
            <button
                type="button"
                onClick={(): void => ruleWizard.show(rule.id)}
                className="text-accent-dark hover:underline"
            >
                {name}
            </button>
        </p>
    )
}
