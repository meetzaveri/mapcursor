import { CLASSIFICATIONS_KEY_PREFIX } from '../../constants/misc'
import { isLegendPresetType } from '../../types/legend'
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

function normalizeClass(row: unknown, i: number): ClassificationClass | null {
    if (!row || typeof row !== 'object') return null
    const r = row as Record<string, unknown>
    if (typeof r.id !== 'string') return null
    return {
        id: r.id,
        presetId: str(r.presetId),
        position: num(r.position) ?? i,
        min: num(r.min),
        max: num(r.max),
        value: str(r.value),
        label: str(r.label),
    }
}

// Hasura's numeric arrives as a string or a number; both are accepted.
export function normalizeClassification(row: unknown): Classification | null {
    if (!row || typeof row !== 'object') return null
    const r = row as Record<string, unknown>
    if (typeof r.id !== 'string' || typeof r.propertyId !== 'string')
        return null
    if (!isLegendPresetType(r.elementType as string)) return null
    if (r.kind !== 'range' && r.kind !== 'category') return null
    const classes = Array.isArray(r.classes)
        ? r.classes
              .map(normalizeClass)
              .filter((c): c is ClassificationClass => c !== null)
              .sort((a, b) => a.position - b.position)
        : []
    return {
        id: r.id,
        baseId: str(r.baseId),
        propertyId: r.propertyId,
        elementType: r.elementType as Classification['elementType'],
        kind: r.kind,
        fallbackPresetId: str(r.fallbackPresetId),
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

// A preset or property that no longer exists reads as absent: the
// database would have SET NULL / CASCADEd, the local copy must agree.
export function pruneClassifications(
    rules: readonly Classification[],
    presetIds: ReadonlySet<string>,
    propertyIds: ReadonlySet<string>
): Classification[] {
    const keep = (id: string | null): string | null =>
        id !== null && presetIds.has(id) ? id : null
    return rules
        .filter((rule) => propertyIds.has(rule.propertyId))
        .map((rule) => ({
            ...rule,
            fallbackPresetId: keep(rule.fallbackPresetId),
            classes: rule.classes.map((c) => ({
                ...c,
                presetId: keep(c.presetId),
            })),
        }))
}

export function remapClassifications(
    rules: readonly Classification[],
    {
        baseId,
        presetIdMap,
        propertyIdMap,
        newId,
    }: {
        baseId: string
        presetIdMap: ReadonlyMap<string, string>
        propertyIdMap: ReadonlyMap<string, string>
        newId: () => string
    }
): Classification[] {
    const preset = (id: string | null): string | null =>
        id === null ? null : (presetIdMap.get(id) ?? null)
    return rules.flatMap((rule) => {
        const propertyId = propertyIdMap.get(rule.propertyId)
        if (!propertyId) return []
        return [
            {
                ...rule,
                id: newId(),
                baseId,
                propertyId,
                fallbackPresetId: preset(rule.fallbackPresetId),
                classes: rule.classes.map((c) => ({
                    ...c,
                    id: newId(),
                    presetId: preset(c.presetId),
                })),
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
        fallbackPresetId: rule.fallbackPresetId,
        datasetId: rule.datasetId,
        position: rule.position,
    }
}

export function classColumns(
    rule: Classification,
    baseId: string
): Record<string, unknown>[] {
    return rule.classes.map((c) => ({
        id: c.id,
        baseId,
        classificationId: rule.id,
        presetId: c.presetId,
        position: c.position,
        min: c.min,
        max: c.max,
        value: c.value,
        label: c.label,
    }))
}
