import { CLASSIFICATIONS_KEY_PREFIX } from '../../constants/misc'
import { isLegendPresetType } from '../../types/legend'
import { isRuleStyleKey, parseStyleValue } from './ruleStyles'
import type { StyleValue } from './ruleStyles'
import type {
    Classification,
    ClassificationClass,
} from '../../types/classification'

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)
const num = (v: unknown): number | null => {
    if (typeof v === 'number' && Number.isFinite(v)) return v
    if (
        typeof v === 'string' &&
        v.trim() !== '' &&
        Number.isFinite(Number(v))
    ) {
        return Number(v)
    }
    return null
}

function normalizeClass(
    row: unknown,
    i: number,
    readStyle: (v: unknown) => StyleValue | null
): ClassificationClass | null {
    if (!row || typeof row !== 'object') return null
    const r = row as Record<string, unknown>
    if (typeof r.id !== 'string') return null
    return {
        id: r.id,
        position: num(r.position) ?? i,
        min: num(r.min),
        max: num(r.max),
        value: str(r.value),
        label: str(r.label),
        styleValue: readStyle(r.styleValue),
    }
}

// Hasura's numeric arrives as a string or a number; both are accepted.
export function normalizeClassification(row: unknown): Classification | null {
    if (!row || typeof row !== 'object') return null
    const r = row as Record<string, unknown>
    if (typeof r.id !== 'string' || typeof r.propertyId !== 'string')
        return null
    const elementType = r.elementType as string
    if (!isLegendPresetType(elementType)) return null
    const { styleKey } = r
    if (!isRuleStyleKey(styleKey, elementType)) return null
    if (r.kind !== 'range' && r.kind !== 'category') return null
    const readStyle = (v: unknown): StyleValue | null =>
        parseStyleValue(elementType, styleKey, v)
    const classes = Array.isArray(r.classes)
        ? r.classes
              .map((c, i) => normalizeClass(c, i, readStyle))
              .filter((c): c is ClassificationClass => c !== null)
              .sort((a, b) => a.position - b.position)
        : []
    return {
        id: r.id,
        baseId: str(r.baseId),
        propertyId: r.propertyId,
        elementType,
        kind: r.kind,
        styleKey,
        fallbackValue: readStyle(r.fallbackValue),
        datasetId: str(r.datasetId),
        position: num(r.position) ?? 0,
        createdBy: str(r.createdBy),
        classes,
    }
}

export function normalizeClassifications(rows: unknown): Classification[] {
    if (!Array.isArray(rows)) return []
    return rows
        .map(normalizeClassification)
        .filter((c): c is Classification => c !== null)
        .sort((a, b) => a.position - b.position)
}

const keyFor = (baseId: string): string =>
    `${CLASSIFICATIONS_KEY_PREFIX}${baseId}`

export function readClassificationsLocal(baseId: string): Classification[] {
    try {
        const raw = localStorage.getItem(keyFor(baseId))
        return raw ? normalizeClassifications(JSON.parse(raw)) : []
    } catch (_) {
        return []
    }
}

export function writeClassificationsLocal(
    baseId: string,
    rules: readonly Classification[]
): void {
    try {
        if (rules.length === 0) localStorage.removeItem(keyFor(baseId))
        else localStorage.setItem(keyFor(baseId), JSON.stringify(rules))
    } catch (_) {}
}

// Copies rules onto another base's properties. A rule whose property did not
// come along is dropped.
export function remapClassifications(
    rules: readonly Classification[],
    {
        baseId,
        propertyIdMap,
        newId,
    }: {
        baseId: string
        propertyIdMap: ReadonlyMap<string, string>
        newId: () => string
    }
): Classification[] {
    return rules.flatMap((rule) => {
        const propertyId = propertyIdMap.get(rule.propertyId)
        if (!propertyId) return []
        return [
            {
                ...rule,
                id: newId(),
                baseId,
                propertyId,
                classes: rule.classes.map((c) => ({ ...c, id: newId() })),
            },
        ]
    })
}

export function ruleColumns(
    rule: Classification,
    baseId: string
): Record<string, unknown> {
    return {
        id: rule.id,
        baseId,
        propertyId: rule.propertyId,
        elementType: rule.elementType,
        kind: rule.kind,
        styleKey: rule.styleKey,
        fallbackValue: rule.fallbackValue,
        datasetId: rule.datasetId,
        position: rule.position,
    }
}

export function classColumns(
    rule: Classification,
    baseId: string
): Record<string, unknown>[] {
    // styleValue is NOT NULL, and a class without one paints nothing.
    return rule.classes
        .filter((c) => c.styleValue !== null)
        .map((c) => ({
            id: c.id,
            baseId,
            classificationId: rule.id,
            styleValue: c.styleValue,
            position: c.position,
            min: c.min,
            max: c.max,
            value: c.value,
            label: c.label,
        }))
}
