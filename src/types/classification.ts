import type { LegendPresetType } from './legend'
import type {
    RuleStyleKey,
    StyleValue,
} from '../utils/classification/ruleStyles'

export type ClassificationKind = 'range' | 'category'

// Range: min is inclusive, max exclusive; null means open-ended.
// Category: `value` must equal the object's value as text.
export interface ClassificationClass {
    id: string
    position: number
    min: number | null
    max: number | null
    value: string | null
    label: string | null
    styleValue: StyleValue | null
}

// One rule drives one style of one element type. It paints over the
// object's own style and is never written to the object.
export interface Classification {
    id: string
    baseId: string | null
    propertyId: string
    elementType: LegendPresetType
    kind: ClassificationKind
    styleKey: RuleStyleKey
    fallbackValue: StyleValue | null
    datasetId: string | null
    position: number
    createdBy: string | null
    classes: ClassificationClass[]
}

export type ClassificationInput = Omit<
    Classification,
    'id' | 'baseId' | 'position' | 'createdBy'
>
