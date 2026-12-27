import { areaFillTypeToDb } from './areaFill'
import { readOpacity } from './canvasUtils'
import {
    borderColorOf,
    borderWidthOf,
    iconOf,
    iconSizeOf,
    isElementStyleKey,
    pointRadiusOf,
    strokeOpacityOf,
    supportsStyleKey,
} from './elementStyle'
import { readProperties, setProperties } from './geometry'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RecordLike = any

const isLinear = (type: unknown): boolean => type === 'area' || type === 'route'
const isRound = (type: unknown): boolean =>
    type === 'point' || type === 'circle'

// What a group-wide style change writes to one member, or null when the
// property means nothing for that member's type.
export function groupStylePatch(
    record: RecordLike,
    key: string,
    value: unknown
): Record<string, unknown> | null {
    const type = record?.componentType
    if (isElementStyleKey(key)) {
        return supportsStyleKey(type, key) ? { [key]: value } : null
    }
    switch (key) {
        case 'fill': {
            if (type === 'area') return { fillColor: value }
            if (!isRound(type)) return null
            const clearsCategory =
                type === 'point' && !!readProperties(record).category
            return {
                fill: value,
                stroke: value,
                ...(clearsCategory
                    ? setProperties(record, { category: undefined })
                    : {}),
            }
        }
        case 'stroke':
        case 'linewidth':
        case 'strokeType':
            return isLinear(type) ? { [key]: value } : null
        case 'fillType':
            return type === 'area'
                ? { fillType: areaFillTypeToDb(value) }
                : null
        case 'opacity':
            return type === 'area' || isRound(type) ? { opacity: value } : null
        default:
            return null
    }
}

// The value the properties toolbar shows for one member; undefined when the
// property does not apply to it.
export function groupStyleValue(record: RecordLike, key: string): unknown {
    const type = record?.componentType
    if (isElementStyleKey(key) && !supportsStyleKey(type, key)) return undefined
    switch (key) {
        case 'fill':
            if (type === 'area') return record.fillColor || record.stroke
            return isRound(type) ? record.fill : undefined
        case 'stroke':
        case 'linewidth':
            return isLinear(type) ? (record[key] ?? undefined) : undefined
        case 'strokeType':
            return isLinear(type) ? (record.strokeType ?? 'solid') : undefined
        case 'opacity':
            return type === 'area' || isRound(type)
                ? readOpacity(record)
                : undefined
        default:
            return elementStyleValue(record, key)
    }
}

export function elementStyleValue(record: RecordLike, key: string): unknown {
    switch (key) {
        case 'fillColor':
            return record?.fillColor || record?.stroke
        case 'strokeOpacity':
            return strokeOpacityOf(record)
        case 'borderColor':
            return borderColorOf(record)
        case 'borderWidth':
            return borderWidthOf(record)
        case 'pointRadius':
            return pointRadiusOf(record)
        case 'icon':
            return iconOf(record)
        case 'iconSize':
            return iconSizeOf(record)
        default:
            return undefined
    }
}
