import type {
    Classification,
    ClassificationClass,
} from '../../types/classification'
import type { StyleValue } from './ruleStyles'
import type { ObjectOverlay } from './styleOverlay'

export interface ClassifiedObject {
    id: string
    componentType: string
    datasetId?: string | null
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

export function appliesTo(
    rule: Pick<Classification, 'elementType' | 'datasetId'>,
    object: ClassifiedObject
): boolean {
    if (object.componentType !== rule.elementType) return false
    return rule.datasetId === null || object.datasetId === rule.datasetId
}

export interface Evaluation {
    overlays: Map<string, ObjectOverlay>
    // Objects per class id, and per rule id for those that match no class.
    // Counts matches, whether or not a rule higher up wins the style.
    counts: Map<string, number>
}

// Rules run in list order and the first match wins each style. A rule's "no
// value" style is only used where no rule matched at all.
export function evaluateRules(
    rules: readonly Classification[],
    objects: readonly ClassifiedObject[],
    valuesByProperty: ReadonlyMap<string, ReadonlyMap<string, unknown>>
): Evaluation {
    const overlays = new Map<string, ObjectOverlay>()
    const counts = new Map<string, number>()
    const ordered = [...rules].sort((a, b) => a.position - b.position)
    const bump = (id: string): void => {
        counts.set(id, (counts.get(id) ?? 0) + 1)
    }

    objects.forEach((object) => {
        const matched: ObjectOverlay = { styles: {}, ruleIds: {} }
        const fallback: ObjectOverlay = { styles: {}, ruleIds: {} }
        const offer = (
            target: ObjectOverlay,
            rule: Classification,
            value: StyleValue | null
        ): void => {
            if (value === null || target.styles[rule.styleKey] !== undefined) {
                return
            }
            target.styles[rule.styleKey] = value
            target.ruleIds[rule.styleKey] = rule.id
        }
        ordered.forEach((rule) => {
            if (!appliesTo(rule, object)) return
            const value = valuesByProperty.get(rule.propertyId)?.get(object.id)
            const cls = matchClass(rule, value)
            bump(cls ? cls.id : rule.id)
            if (cls) offer(matched, rule, cls.styleValue)
            else offer(fallback, rule, rule.fallbackValue)
        })
        const overlay: ObjectOverlay = {
            styles: { ...fallback.styles, ...matched.styles },
            ruleIds: { ...fallback.ruleIds, ...matched.ruleIds },
        }
        if (Object.keys(overlay.styles).length > 0) {
            overlays.set(object.id, overlay)
        }
    })
    return { overlays, counts }
}

const fmt = (n: number): string =>
    n.toLocaleString(undefined, { maximumFractionDigits: 2 })

export function classLabel(
    kind: Classification['kind'],
    cls: Pick<ClassificationClass, 'min' | 'max' | 'value' | 'label'>
): string {
    if (cls.label) return cls.label
    if (kind === 'category') return cls.value ?? ''
    if (cls.min === null && cls.max === null) return 'Any value'
    if (cls.min === null) return `< ${fmt(cls.max!)}`
    if (cls.max === null) return `≥ ${fmt(cls.min)}`
    return `${fmt(cls.min)} – ${fmt(cls.max)}`
}
