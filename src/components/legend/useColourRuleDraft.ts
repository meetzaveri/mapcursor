import { useEffect, useMemo, useRef, useState } from 'react'

import { useBaseContext } from '../../views/Base/baseContext'
import { isNumericMetaType } from '../../types/metaProperty'
import { LEGEND_PRESET_TYPES } from '../../types/legend'
import {
    categoricalColors,
    categoryClasses,
    equalIntervalClasses,
    sequentialColors,
} from '../../utils/classification/autoClasses'
import {
    NO_DATA_COLOUR,
    colourOfPreset,
} from '../../utils/classification/colourRule'
import type {
    ColourClassDraft,
    ColourRuleDraft,
} from '../../utils/classification/colourRule'
import type { Classification } from '../../types/classification'
import type { LegendPresetType } from '../../types/legend'
import type { MetaProperty } from '../../types/metaProperty'

export const DEFAULT_CLASS_COUNT = 3
export const MIN_CLASS_COUNT = 2
export const MAX_CLASS_COUNT = 6

export interface ColourRuleDraftState {
    typeCounts: Partial<Record<LegendPresetType, number>>
    properties: MetaProperty[]
    elementType: LegendPresetType | null
    setElementType: (t: LegendPresetType) => void
    property: MetaProperty | null
    setPropertyId: (id: string) => void
    classCount: number
    setClassCount: (n: number) => void
    classes: ColourClassDraft[]
    setBreak: (index: number, value: number | null) => void
    setColour: (index: number, colour: string) => void
    noDataColour: string | null
    setNoDataColour: (c: string | null) => void
    loading: boolean
    emptyValues: boolean
    error: string | null
    toDraft: () => ColourRuleDraft | null
}

function breaksAreValid(classes: readonly ColourClassDraft[]): boolean {
    for (let i = 0; i < classes.length - 1; i++) {
        const max = classes[i]!.max
        if (max === null || !Number.isFinite(max)) return false
        const lower = classes[i]!.min
        if (lower !== null && lower >= max) return false
    }
    return true
}

export function useColourRuleDraft(
    open: boolean,
    editing: Classification | null
): ColourRuleDraftState {
    const { componentStore, meta, legendPresets, loadPropertyValues } =
        useBaseContext()

    const typeCounts = useMemo(() => {
        const counts: Partial<Record<LegendPresetType, number>> = {}
        Object.values(componentStore).forEach((r) => {
            const t = r.componentType as LegendPresetType
            if (LEGEND_PRESET_TYPES.includes(t))
                counts[t] = (counts[t] ?? 0) + 1
        })
        return counts
    }, [componentStore])

    const properties = useMemo(
        () => meta.metaProperties.filter((p) => p.type !== 'image'),
        [meta.metaProperties]
    )

    const [elementType, setElementType] = useState<LegendPresetType | null>(
        null
    )
    const [propertyId, setPropertyId] = useState<string | null>(null)
    const [classCount, setClassCount] = useState(DEFAULT_CLASS_COUNT)
    const [classes, setClasses] = useState<ColourClassDraft[]>([])
    const [noDataColour, setNoDataColour] = useState<string | null>(null)
    const [loading, setLoading] = useState(false)
    const [emptyValues, setEmptyValues] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const seededKey = useRef<string | null>(null)

    useEffect(() => {
        if (!open) return
        setError(null)
        if (editing) {
            const byId = new Map(legendPresets.map((p) => [p.id, p]))
            const colour = (id: string | null): string =>
                colourOfPreset(id ? byId.get(id) : undefined) ?? NO_DATA_COLOUR
            const count = Math.max(MIN_CLASS_COUNT, editing.classes.length)
            seededKey.current = `${editing.propertyId}|${editing.elementType}|${count}`
            setElementType(editing.elementType)
            setPropertyId(editing.propertyId)
            setClassCount(count)
            setClasses(
                editing.classes.map((c) => ({
                    min: c.min,
                    max: c.max,
                    value: c.value,
                    colour: colour(c.presetId),
                }))
            )
            setNoDataColour(
                editing.fallbackPresetId
                    ? colour(editing.fallbackPresetId)
                    : null
            )
            return
        }
        seededKey.current = null
        const busiest = (
            Object.entries(typeCounts) as [LegendPresetType, number][]
        ).sort((a, b) => b[1] - a[1])[0]?.[0]
        setElementType(busiest ?? null)
        const numeric = properties.find((p) => isNumericMetaType(p.type))
        setPropertyId((numeric ?? properties[0])?.id ?? null)
        setClassCount(DEFAULT_CLASS_COUNT)
        setNoDataColour(null)
        // Seed once per opening; later store changes must not reset choices.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, editing])

    const property = properties.find((p) => p.id === propertyId) ?? null
    const numeric = property ? isNumericMetaType(property.type) : false

    useEffect(() => {
        if (!open || !property || !elementType) return
        // The rule being edited already has its classes: keep them until the
        // selection moves away from what it was seeded with.
        const key = `${property.id}|${elementType}|${classCount}`
        if (key === seededKey.current) return
        seededKey.current = null
        let cancelled = false
        setLoading(true)
        loadPropertyValues(property.id)
            .then((rows) => {
                if (cancelled) return
                const ofType = rows.filter(
                    (r) =>
                        componentStore[r.objectId]?.componentType ===
                        elementType
                )
                setEmptyValues(ofType.length === 0)
                const values = ofType.map((r) => r.value)
                if (numeric) {
                    const next = equalIntervalClasses(
                        values.map((v) => Number(v)),
                        classCount
                    )
                    const colours = sequentialColors(next.length)
                    setClasses(
                        next.map((c, i) => ({ ...c, colour: colours[i]! }))
                    )
                } else {
                    const next = categoryClasses(values)
                    const colours = categoricalColors(next.length)
                    setClasses(
                        next.map((c, i) => ({ ...c, colour: colours[i]! }))
                    )
                }
            })
            .catch(() => !cancelled && setError('Could not read the values.'))
            .finally(() => !cancelled && setLoading(false))
        return (): void => {
            cancelled = true
        }
        // componentStore is read at load time; re-running on every edit would
        // throw away hand-tuned breaks.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        open,
        property?.id,
        elementType,
        classCount,
        numeric,
        loadPropertyValues,
    ])

    const setBreak = (index: number, value: number | null): void =>
        setClasses((prev) =>
            prev.map((c, i) => {
                if (i === index) return { ...c, max: value }
                if (i === index + 1) return { ...c, min: value }
                return c
            })
        )

    const setColour = (index: number, colour: string): void =>
        setClasses((prev) =>
            prev.map((c, i) => (i === index ? { ...c, colour } : c))
        )

    const toDraft = (): ColourRuleDraft | null => {
        if (!elementType || !property || classes.length === 0) return null
        if (numeric && !breaksAreValid(classes)) {
            setError('Each break must be larger than the one before it.')
            return null
        }
        setError(null)
        return {
            elementType,
            propertyId: property.id,
            propertyName: property.name,
            kind: numeric ? 'range' : 'category',
            classes,
            noDataColour,
        }
    }

    return {
        typeCounts,
        properties,
        elementType,
        setElementType,
        property,
        setPropertyId,
        classCount,
        setClassCount,
        classes,
        setBreak,
        setColour,
        noDataColour,
        setNoDataColour,
        loading,
        emptyValues,
        error,
        toDraft,
    }
}
