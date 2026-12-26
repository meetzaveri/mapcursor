import { AREA_DEFAULT_OPACITY } from '../areaFill'
import { generateUUID } from '../misc'
import { classLabel } from './evaluate'
import type {
    Classification,
    ClassificationInput,
    ClassificationKind,
} from '../../types/classification'
import type {
    LegendPreset,
    LegendPresetStyle,
    LegendPresetType,
} from '../../types/legend'
import type { LegendPresetInput } from '../../hooks/useLegendPresets'

export const NO_DATA_COLOUR = '#BDBDBD'

export interface ColourClassDraft {
    min: number | null
    max: number | null
    value: string | null
    colour: string
}

export interface ColourRuleDraft {
    elementType: LegendPresetType
    propertyId: string
    propertyName: string
    kind: ClassificationKind
    classes: ColourClassDraft[]
    noDataColour: string | null
}

// Areas take their colour from stroke (the fill is derived from it).
export function styleForColour(
    type: LegendPresetType,
    colour: string
): LegendPresetStyle {
    switch (type) {
        case 'area':
            return {
                stroke: colour,
                linewidth: 1,
                strokeType: null,
                fillType: null,
                opacity: Math.max(AREA_DEFAULT_OPACITY, 0.7),
            }
        case 'route':
            return { stroke: colour, linewidth: 3, strokeType: null }
        default:
            return { fill: colour }
    }
}

export function colourOfPreset(
    preset: LegendPreset | undefined
): string | null {
    if (!preset) return null
    return preset.elementType === 'area' || preset.elementType === 'route'
        ? (preset.style.stroke ?? null)
        : (preset.style.fill ?? null)
}

export interface ColourRulePlan {
    toCreate: { slot: number; input: LegendPresetInput }[]
    toUpdate: { id: string; input: LegendPresetInput }[]
    toDelete: string[]
    build: (createdIds: readonly string[]) => ClassificationInput
}

// Slot i < classes.length is class i; the last slot is "no value". An
// edited rule keeps its presets slot by slot, so bound objects keep ids.
export function planColourRule(
    draft: ColourRuleDraft,
    existing: Classification | undefined,
    presets: readonly LegendPreset[]
): ColourRulePlan {
    const live = new Set(presets.map((p) => p.id))
    const previousIds = existing
        ? [
              ...existing.classes.map((c) => c.presetId),
              existing.fallbackPresetId,
          ]
        : []
    const reusable = (slot: number): string | null => {
        if (!existing) return null
        const id =
            slot < draft.classes.length
                ? (existing.classes[slot]?.presetId ?? null)
                : existing.fallbackPresetId
        return id && live.has(id) ? id : null
    }

    const slots: { name: string; colour: string }[] = draft.classes.map(
        (c, i) => ({
            name: `${draft.propertyName}: ${classLabel(draft.kind, {
                id: '',
                presetId: null,
                position: i,
                min: c.min,
                max: c.max,
                value: c.value,
                label: null,
            })}`,
            colour: c.colour,
        })
    )
    if (draft.noDataColour) {
        slots.push({
            name: `${draft.propertyName}: no value`,
            colour: draft.noDataColour,
        })
    }

    const toCreate: ColourRulePlan['toCreate'] = []
    const toUpdate: ColourRulePlan['toUpdate'] = []
    const assigned: (string | null)[] = slots.map((slot, i) => {
        const fallbackSlot =
            draft.noDataColour !== null && i === slots.length - 1
        const input: LegendPresetInput = {
            name: slot.name,
            elementType: draft.elementType,
            style: styleForColour(draft.elementType, slot.colour),
        }
        const id = reusable(fallbackSlot ? draft.classes.length : i)
        if (id) toUpdate.push({ id, input })
        else toCreate.push({ slot: i, input })
        return id
    })

    const kept = new Set(assigned.filter((id): id is string => id !== null))
    const toDelete = previousIds.filter(
        (id): id is string => id !== null && live.has(id) && !kept.has(id)
    )

    return {
        toCreate,
        toUpdate,
        toDelete,
        build: (createdIds): ClassificationInput => {
            const ids = [...assigned]
            toCreate.forEach(({ slot }, k) => {
                ids[slot] = createdIds[k] ?? null
            })
            return {
                propertyId: draft.propertyId,
                elementType: draft.elementType,
                kind: draft.kind,
                datasetId: existing?.datasetId ?? null,
                fallbackPresetId: draft.noDataColour
                    ? (ids[slots.length - 1] ?? null)
                    : null,
                classes: draft.classes.map((c, i) => ({
                    id: generateUUID(),
                    presetId: ids[i] ?? null,
                    position: i,
                    min: c.min,
                    max: c.max,
                    value: c.value,
                    label: null,
                })),
            }
        },
    }
}
