import type { LegendPresetType } from './legend'

export type ClassificationKind = 'range' | 'category'

// Range: min is inclusive, max exclusive; null means open-ended.
// Category: `value` must equal the object's value as text.
export interface ClassificationClass {
    id: string
    presetId: string | null
    position: number
    min: number | null
    max: number | null
    value: string | null
    label: string | null
}

export interface Classification {
    id: string
    baseId: string | null
    propertyId: string
    elementType: LegendPresetType
    kind: ClassificationKind
    fallbackPresetId: string | null
    datasetId: string | null
    position: number
    createdBy: string | null
    classes: ClassificationClass[]
}

export type ClassificationInput = Omit<
    Classification,
    'id' | 'baseId' | 'position' | 'createdBy'
>
