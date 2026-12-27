import { META_NAME_MAX_LENGTH, validateMetaValue } from '../metaValue'
import type {
    MetaObjectType,
    MetaProperty,
    MetaPropertySet,
    MetaPropertyType,
    MetaValue,
} from '../../types/metaProperty'

export interface MetaSourceObject {
    objectId: string
    objectType: MetaObjectType
    properties: Record<string, unknown>
}

interface KeyPlan {
    key: string
    name: string
    type: MetaPropertyType
}

function cleanName(key: string): string {
    return key.trim().replace(/\s+/g, ' ').slice(0, META_NAME_MAX_LENGTH).trim()
}

function uniqueName(name: string, taken: Set<string>): string {
    if (!taken.has(name.toLowerCase())) return name
    for (let n = 2; ; n++) {
        const suffix = ` (${n})`
        const candidate = name.slice(0, META_NAME_MAX_LENGTH - suffix.length) + suffix
        if (!taken.has(candidate.toLowerCase())) return candidate
    }
}

const isNumber = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v)

function toText(value: unknown): string {
    if (typeof value === 'string') return value
    if (typeof value === 'object') return JSON.stringify(value)
    return String(value)
}

// A key is a Number property only when every non-null value is a number;
// anything mixed or non-numeric becomes Text.
function planKeys(objects: readonly MetaSourceObject[]): KeyPlan[] {
    const order: string[] = []
    const numeric = new Map<string, boolean>()
    objects.forEach(({ properties }) => {
        Object.entries(properties).forEach(([key, value]) => {
            if (value === null || value === undefined) return
            if (!numeric.has(key)) {
                order.push(key)
                numeric.set(key, true)
            }
            if (!isNumber(value)) numeric.set(key, false)
        })
    })

    const taken = new Set<string>()
    const plans: KeyPlan[] = []
    order.forEach((key) => {
        const cleaned = cleanName(key)
        if (!cleaned) return
        const name = uniqueName(cleaned, taken)
        taken.add(name.toLowerCase())
        plans.push({ key, name, type: numeric.get(key) ? 'number' : 'text' })
    })
    return plans
}

export function inferMetaProperties(
    objects: readonly MetaSourceObject[],
    newId: () => string
): MetaPropertySet {
    const plans = planKeys(objects)
    const properties: MetaProperty[] = plans.map((plan, position) => ({
        id: newId(),
        baseId: null,
        name: plan.name,
        type: plan.type,
        position,
        createdBy: null,
    }))

    const values: MetaValue[] = []
    objects.forEach(({ objectId, objectType, properties: props }) => {
        plans.forEach((plan, i) => {
            const raw = props[plan.key]
            if (raw === null || raw === undefined) return
            const checked = validateMetaValue(
                plan.type,
                plan.type === 'number' ? raw : toText(raw)
            )
            if (!checked.ok) return
            values.push({
                id: newId(),
                baseId: null,
                propertyId: properties[i]!.id,
                objectId,
                objectType,
                value: checked.value,
                createdBy: null,
            })
        })
    })

    const used = new Set(values.map((v) => v.propertyId))
    return { properties: properties.filter((p) => used.has(p.id)), values }
}
