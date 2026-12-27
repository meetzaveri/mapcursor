import { useEffect, useMemo, useRef, useState } from 'react'

import { useBaseContext } from '../../views/Base/baseContext'
import { surfaceUnitsPerMeter } from '../../baseTypes/mercator'
import { isNumericMetaType } from '../../types/metaProperty'
import { LEGEND_PRESET_TYPES } from '../../types/legend'
import {
    categoryClasses,
    equalIntervalClasses,
} from '../../utils/classification/autoClasses'
import {
    defaultFallbackValue,
    defaultStyleValues,
} from '../../utils/classification/autoStyles'
import { appliesTo, matchClass } from '../../utils/classification/evaluate'
import { isRuleStyleKey } from '../../utils/classification/ruleStyles'
import { defaultStyleKeyFor } from '../../utils/classification/ruleDraft'
import type { StyleSeed } from '../../utils/classification/autoStyles'
import type {
    RuleClassDraft,
    RuleDraft,
} from '../../utils/classification/ruleDraft'
import type {
    RuleStyleKey,
    StyleValue,
} from '../../utils/classification/ruleStyles'
import type {
    Classification,
    ClassificationKind,
} from '../../types/classification'
import type { LegendPresetType } from '../../types/legend'
import type { MetaProperty } from '../../types/metaProperty'

export const DEFAULT_CLASS_COUNT = 3
export const MIN_CLASS_COUNT = 2
export const MAX_CLASS_COUNT = 6

export interface RuleDraftState {
    typeCounts: Partial<Record<LegendPresetType, number>>
    properties: MetaProperty[]
    elementType: LegendPresetType | null
    setElementType: (t: LegendPresetType) => void
    styleKey: RuleStyleKey
    setStyleKey: (key: RuleStyleKey) => void
    property: MetaProperty | null
    setPropertyId: (id: string) => void
    kind: ClassificationKind
    classCount: number
    setClassCount: (n: number) => void
    classes: RuleClassDraft[]
    // Objects on the map per class, and those that match none.
    classCounts: number[]
    unmatchedCount: number
    setBreak: (index: number, value: number | null) => void
    setStyleValue: (index: number, value: StyleValue) => void
    fallbackValue: StyleValue | null
    setFallbackValue: (value: StyleValue) => void
    toggleFallback: (on: boolean) => void
    loading: boolean
    error: string | null
    toDraft: () => RuleDraft | null
}

function breaksAreValid(classes: readonly RuleClassDraft[]): boolean {
    for (let i = 0; i < classes.length - 1; i++) {
        const max = classes[i]!.max
        if (max === null || !Number.isFinite(max)) return false
        const lower = classes[i]!.min
        if (lower !== null && lower >= max) return false
    }
    return true
}

export function useRuleDraft(
    open: boolean,
    editing: Classification | null
): RuleDraftState {
    const { componentStore, meta, loadPropertyValues, readMapAnchor } =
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

    const [elementType, setType] = useState<LegendPresetType | null>(null)
    const [styleKey, setKey] = useState<RuleStyleKey>('fillColor')
    const [propertyId, setPropertyId] = useState<string | null>(null)
    const [classCount, setClassCount] = useState(DEFAULT_CLASS_COUNT)
    const [classes, setClasses] = useState<RuleClassDraft[]>([])
    const [fallbackValue, setFallbackValue] = useState<StyleValue | null>(null)
    const [loaded, setLoaded] = useState<{
        propertyId: string
        values: ReadonlyMap<string, unknown>
    } | null>(null)
    const [error, setError] = useState<string | null>(null)
    // What the classes were made for. They are only made again when this
    // changes, so tuned breaks and styles survive everything else.
    const seededKey = useRef<string | null>(null)

    const property = properties.find((p) => p.id === propertyId) ?? null
    const kind: ClassificationKind =
        property && isNumericMetaType(property.type) ? 'range' : 'category'

    useEffect(() => {
        if (!open) return
        setError(null)
        setLoaded(null)
        if (editing) {
            const count = Math.max(MIN_CLASS_COUNT, editing.classes.length)
            seededKey.current = `${editing.propertyId}|${editing.elementType}|${count}`
            const defaults = defaultStyleValues(
                editing,
                editing.kind,
                editing.classes.length
            )
            setType(editing.elementType)
            setKey(editing.styleKey)
            setPropertyId(editing.propertyId)
            setClassCount(count)
            setClasses(
                editing.classes.map((c, i) => ({
                    min: c.min,
                    max: c.max,
                    value: c.value,
                    styleValue: c.styleValue ?? defaults[i]!,
                }))
            )
            setFallbackValue(editing.fallbackValue)
            return
        }
        seededKey.current = null
        const busiest = (
            Object.entries(typeCounts) as [LegendPresetType, number][]
        ).sort((a, b) => b[1] - a[1])[0]?.[0]
        setType(busiest ?? null)
        setKey(defaultStyleKeyFor(busiest ?? 'area'))
        const numeric = properties.find((p) => isNumericMetaType(p.type))
        setPropertyId((numeric ?? properties[0])?.id ?? null)
        setClassCount(DEFAULT_CLASS_COUNT)
        setClasses([])
        setFallbackValue(null)
        // Seed once per opening; later store changes must not reset choices.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, editing])

    useEffect(() => {
        if (!open || !property) return
        let cancelled = false
        setError(null)
        loadPropertyValues(property.id)
            .then((rows) => {
                if (cancelled) return
                setLoaded({
                    propertyId: property.id,
                    values: new Map(rows.map((r) => [r.objectId, r.value])),
                })
            })
            .catch(() => !cancelled && setError('Could not read the values.'))
        return (): void => {
            cancelled = true
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, editing, property?.id, loadPropertyValues])

    const values = loaded?.propertyId === property?.id ? loaded?.values : null

    const objects = useMemo(() => {
        if (!elementType) return []
        const scope = { elementType, datasetId: editing?.datasetId ?? null }
        return Object.values(componentStore).filter((r) => appliesTo(scope, r))
    }, [componentStore, elementType, editing])

    const seedFor = (type: LegendPresetType, key: RuleStyleKey): StyleSeed => {
        const anchor = readMapAnchor()
        const widths = Object.values(componentStore)
            .filter((r) => r.componentType === 'circle' && r.width)
            .map((r) => Number(r.width))
            .sort((a, b) => a - b)
        const median = widths[Math.floor(widths.length / 2)]
        return {
            elementType: type,
            styleKey: key,
            typicalRadius:
                anchor && median
                    ? median / 2 / surfaceUnitsPerMeter(anchor)
                    : null,
        }
    }

    useEffect(() => {
        if (!open || !property || !elementType || !values) return
        const key = `${property.id}|${elementType}|${classCount}`
        if (key === seededKey.current) return
        seededKey.current = key
        const present = objects
            .map((o) => values.get(o.id))
            .filter((v) => v !== undefined && v !== null)
        const next =
            kind === 'range'
                ? equalIntervalClasses(present.map(Number), classCount)
                : categoryClasses(present)
        const styles = defaultStyleValues(
            seedFor(elementType, styleKey),
            kind,
            next.length
        )
        setClasses(
            next.map(({ min, max, value }, i) => ({
                min,
                max,
                value,
                styleValue: styles[i]!,
            }))
        )
        // Only a new subject, or its values arriving, makes new classes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, property?.id, elementType, classCount, kind, values])

    const { classCounts, unmatchedCount } = useMemo(() => {
        const asClasses = classes.map((c, position) => ({
            ...c,
            id: String(position),
            position,
            label: null,
        }))
        const counts = classes.map(() => 0)
        let unmatched = 0
        objects.forEach((o) => {
            const hit = matchClass(
                { kind, classes: asClasses },
                values?.get(o.id)
            )
            if (hit) counts[hit.position]! += 1
            else unmatched += 1
        })
        return { classCounts: counts, unmatchedCount: unmatched }
    }, [classes, kind, objects, values])

    const restyle = (type: LegendPresetType, key: RuleStyleKey): void => {
        const seed = seedFor(type, key)
        const styles = defaultStyleValues(seed, kind, classes.length)
        setKey(key)
        setClasses((prev) =>
            prev.map((c, i) => ({ ...c, styleValue: styles[i]! }))
        )
        setFallbackValue((prev) =>
            prev === null ? null : defaultFallbackValue(seed)
        )
    }

    const setElementType = (type: LegendPresetType): void => {
        setType(type)
        restyle(
            type,
            isRuleStyleKey(styleKey, type) ? styleKey : defaultStyleKeyFor(type)
        )
    }

    const setBreak = (index: number, value: number | null): void =>
        setClasses((prev) =>
            prev.map((c, i) => {
                if (i === index) return { ...c, max: value }
                if (i === index + 1) return { ...c, min: value }
                return c
            })
        )

    const setStyleValue = (index: number, styleValue: StyleValue): void =>
        setClasses((prev) =>
            prev.map((c, i) => (i === index ? { ...c, styleValue } : c))
        )

    const toDraft = (): RuleDraft | null => {
        if (!elementType || !property || classes.length === 0) return null
        if (kind === 'range' && !breaksAreValid(classes)) {
            setError('Each break must be larger than the one before it.')
            return null
        }
        setError(null)
        return {
            id: editing?.id ?? null,
            elementType,
            styleKey,
            propertyId: property.id,
            kind,
            classes,
            fallbackValue,
        }
    }

    return {
        typeCounts,
        properties,
        elementType,
        setElementType,
        styleKey,
        setStyleKey: (key): void => {
            if (elementType) restyle(elementType, key)
        },
        property,
        setPropertyId,
        kind,
        classCount,
        setClassCount,
        classes,
        classCounts,
        unmatchedCount,
        setBreak,
        setStyleValue,
        fallbackValue,
        setFallbackValue,
        toggleFallback: (on): void =>
            setFallbackValue(
                on && elementType
                    ? defaultFallbackValue(seedFor(elementType, styleKey))
                    : null
            ),
        loading: open && !!property && !values && !error,
        error,
        toDraft,
    }
}
