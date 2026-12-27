import { generateUUID } from '../misc'
import type {
    Classification,
    ClassificationInput,
    ClassificationKind,
} from '../../types/classification'
import type { LegendPresetType } from '../../types/legend'
import type { RuleStyleKey, StyleValue } from './ruleStyles'

export interface RuleClassDraft {
    min: number | null
    max: number | null
    value: string | null
    styleValue: StyleValue
}

export interface RuleDraft {
    // The rule being edited; null for a new one.
    id: string | null
    elementType: LegendPresetType
    propertyId: string
    styleKey: RuleStyleKey
    kind: ClassificationKind
    classes: RuleClassDraft[]
    fallbackValue: StyleValue | null
}

export function defaultStyleKeyFor(type: LegendPresetType): RuleStyleKey {
    return type === 'route' ? 'strokeColor' : 'fillColor'
}

export function buildRule(
    draft: RuleDraft,
    existing: Classification | undefined
): ClassificationInput {
    return {
        propertyId: draft.propertyId,
        elementType: draft.elementType,
        kind: draft.kind,
        styleKey: draft.styleKey,
        fallbackValue: draft.fallbackValue,
        datasetId: existing?.datasetId ?? null,
        classes: draft.classes.map((c, position) => ({
            ...c,
            id: generateUUID(),
            position,
            label: null,
        })),
    }
}
