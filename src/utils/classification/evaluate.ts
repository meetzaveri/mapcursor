import type {
    Classification,
    ClassificationClass,
} from '../../types/classification'

export interface ClassifiedObject {
    id: string
    componentType: string
    datasetId?: string | null
    legendPresetId?: string | null
}

const toNumber = (value: unknown): number | null => {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null
    if (typeof value === 'string' && value.trim() !== '') {
        const n = Number(value.trim())
        return Number.isFinite(n) ? n : null
    }
    return null
}

const byPosition = (a: ClassificationClass, b: ClassificationClass): number =>
    a.position - b.position

export function matchClass(
    rule: Pick<Classification, 'kind' | 'classes'>,
    value: unknown
): ClassificationClass | null {
    if (value === null || value === undefined) return null
    const classes = [...rule.classes].sort(byPosition)
    if (rule.kind === 'category') {
        const text = typeof value === 'string' ? value : String(value)
        return classes.find((c) => c.value === text) ?? null
    }
    const n = toNumber(value)
    if (n === null) return null
    return (
        classes.find(
            (c) =>
                (c.min === null || n >= c.min) && (c.max === null || n < c.max)
        ) ?? null
    )
}

export function presetForValue(
    rule: Classification,
    value: unknown
): string | null {
    return matchClass(rule, value)?.presetId ?? rule.fallbackPresetId
}

export function appliesTo(
    rule: Classification,
    object: ClassifiedObject
): boolean {
    if (object.componentType !== rule.elementType) return false
    return rule.datasetId === null || object.datasetId === rule.datasetId
}

export function rulePresetIds(rule: Classification): Set<string> {
    const ids = new Set<string>()
    rule.classes.forEach((c) => c.presetId && ids.add(c.presetId))
    if (rule.fallbackPresetId) ids.add(rule.fallbackPresetId)
    return ids
}

// The rule wins over hand-picked presets, but only where it has a preset to
// give. An object with no matching class (and no fallback) is left alone,
// except that it is unbound from the rule's own presets, so the legend
// does not count it under a class its value no longer belongs to.
export function evaluateRules(
    rules: readonly Classification[],
    objects: readonly ClassifiedObject[],
    valuesByProperty: ReadonlyMap<string, ReadonlyMap<string, unknown>>
): Map<string, string | null> {
    const result = new Map<string, string | null>()
    const claimed = new Set<string>()
    rules.forEach((rule) => {
        const values = valuesByProperty.get(rule.propertyId)
        const owned = rulePresetIds(rule)
        objects.forEach((object) => {
            if (claimed.has(object.id) || !appliesTo(rule, object)) return
            claimed.add(object.id)
            const presetId = presetForValue(rule, values?.get(object.id))
            if (presetId) result.set(object.id, presetId)
            else if (
                object.legendPresetId &&
                owned.has(object.legendPresetId)
            ) {
                result.set(object.id, null)
            }
        })
    })
    return result
}

const fmt = (n: number): string =>
    n.toLocaleString(undefined, { maximumFractionDigits: 2 })

export function classLabel(
    kind: Classification['kind'],
    cls: ClassificationClass
): string {
    if (cls.label) return cls.label
    if (kind === 'category') return cls.value ?? ''
    if (cls.min === null && cls.max === null) return 'Any value'
    if (cls.min === null) return `< ${fmt(cls.max!)}`
    if (cls.max === null) return `≥ ${fmt(cls.min)}`
    return `${fmt(cls.min)} – ${fmt(cls.max)}`
}
