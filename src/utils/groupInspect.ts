import { isElementStyleKey, isPaintedType } from './elementStyle'
import { groupStyleValue } from './groupElementStyle'
import type { ElementStyleKey } from './elementStyle'
import { readProperties } from './geometry'
import type { ComponentMetadata } from '../types/base'

export const MIXED = '__MIXED__'

type ComponentType =
    | 'rectangle'
    | 'circle'
    | 'diamond'
    | 'frame'
    | 'text'
    | 'text'
    | 'arrowLine'
    | 'pencil'
    | 'divider'

type InspectableProperty =
    | 'fill'
    | 'stroke'
    | 'linewidth'
    | 'strokeType'
    | 'opacity'
    | 'textColor'
    | 'textSize'
    | 'textFontFamily'
    | ElementStyleKey

interface ChildMetadata {
    opacity?: number
    textFill?: string
    textFontSize?: number
    textFontFamily?: string
    [key: string]: unknown
}

interface ChildEntry {
    componentType?: ComponentType | string
    fill?: string
    stroke?: string
    linewidth?: number
    strokeType?: string | null
    textColor?: string
    metadata?: ComponentMetadata | null
    [key: string]: unknown
}

interface SelectedGroupLike {
    elementData?: {
        children?: ChildEntry[]
    }
}

interface DefaultsForInspect {
    defaultFill: string
    defaultStrokeColor: string
    defaultLinewidth: number
    defaultStrokeType: string | null
    defaultOpacity: number
    defaultTextColor: string
    defaultTextSize: string | number
    defaultTextFontFamily: string
}

const ACCEPTS: Record<
    Exclude<InspectableProperty, ElementStyleKey>,
    Set<string>
> = {
    fill: new Set(['rectangle', 'circle', 'diamond', 'frame']),
    stroke: new Set([
        'rectangle',
        'circle',
        'diamond',
        'frame',
        'arrowLine',
        'pencil',
    ]),
    linewidth: new Set([
        'rectangle',
        'circle',
        'diamond',
        'frame',
        'arrowLine',
        'pencil',
    ]),
    strokeType: new Set([
        'rectangle',
        'circle',
        'diamond',
        'frame',
        'arrowLine',
        'divider',
        'pencil',
    ]),
    opacity: new Set([
        'rectangle',
        'diamond',
        'frame',
        'arrowLine',
        'text',
        'text',
        'pencil',
    ]),
    textColor: new Set(['text', 'text', 'rectangle', 'diamond', 'circle']),
    textSize: new Set([
        'text',
        'text',
        'rectangle',
        'diamond',
        'circle',
    ]),
    textFontFamily: new Set([
        'text',
        'text',
        'rectangle',
        'diamond',
        'circle',
    ]),
}

function readChildValue(child: ChildEntry, key: InspectableProperty): unknown {
    if (!child) return undefined
    const meta = readProperties(child) as ChildMetadata
    switch (key) {
        case 'fill':
            return child.fill
        case 'stroke':
            return child.stroke
        case 'linewidth':
            return child.linewidth
        case 'strokeType':
            return child.strokeType ?? 'solid'
        case 'opacity':
            if (typeof child.opacity === 'number') return child.opacity
            return meta.opacity ?? 1
        case 'textColor':
            if (
                child.componentType === 'text' ||
                child.componentType === 'circle'
            )
                return child.textColor
            return meta.textFill
        case 'textSize':
            return meta.textFontSize
        case 'textFontFamily':
            return meta.textFontFamily
        default:
            return undefined
    }
}

const NOT_APPLICABLE = Symbol('not applicable')

function readMemberValue(child: ChildEntry, key: InspectableProperty): unknown {
    const isTextKey = key.startsWith('text')
    if (isPaintedType(child.componentType) && !isTextKey) {
        const value = groupStyleValue(child, key)
        return value === undefined ? NOT_APPLICABLE : value
    }
    if (isElementStyleKey(key)) return NOT_APPLICABLE
    return ACCEPTS[key].has(String(child.componentType))
        ? readChildValue(child, key)
        : NOT_APPLICABLE
}

function valueKey(v: unknown): string {
    if (v === undefined) return 'undefined'
    if (v === null) return 'null'
    if (typeof v === 'number') return `n:${v}`
    if (typeof v === 'string') return `s:${v}`
    return JSON.stringify(v)
}

export function inspectGroup(
    selectedGroup: SelectedGroupLike | null | undefined,
    propertyKey: InspectableProperty
): unknown {
    const children = selectedGroup?.elementData?.children
    if (!Array.isArray(children) || children.length === 0) return null

    let firstValue: unknown
    let firstKey: string | undefined
    let any = false
    for (let i = 0; i < children.length; i++) {
        const c = children[i]
        if (!c) continue
        const v = readMemberValue(c, propertyKey)
        if (v === NOT_APPLICABLE) continue
        const k = valueKey(v)
        if (!any) {
            firstValue = v
            firstKey = k
            any = true
            continue
        }
        if (k !== firstKey) return MIXED
    }
    if (!any) return null
    return firstValue
}

export function inspectGroupValues(
    selectedGroup: SelectedGroupLike | null | undefined,
    defaults: DefaultsForInspect
): {
    fill: unknown
    stroke: unknown
    linewidth: unknown
    strokeType: unknown
    opacity: unknown
    textColor: unknown
    textSize: unknown
    textFontFamily: unknown
} & Record<ElementStyleKey, unknown> {
    const get = (key: InspectableProperty, fallback: unknown): unknown => {
        const v = inspectGroup(selectedGroup, key)
        if (v === null || v === undefined) return fallback
        return v
    }
    return {
        fill: get('fill', defaults.defaultFill),
        stroke: get('stroke', defaults.defaultStrokeColor),
        linewidth: get('linewidth', defaults.defaultLinewidth),
        strokeType: get('strokeType', defaults.defaultStrokeType ?? 'solid'),
        opacity: get('opacity', defaults.defaultOpacity ?? 1),
        textColor: get('textColor', defaults.defaultTextColor),
        textSize: get('textSize', defaults.defaultTextSize),
        textFontFamily: get('textFontFamily', defaults.defaultTextFontFamily),
        fillColor: get('fillColor', null),
        strokeOpacity: get('strokeOpacity', 1),
        borderColor: get('borderColor', null),
        borderWidth: get('borderWidth', null),
        pointRadius: get('pointRadius', null),
        icon: get('icon', null),
        iconSize: get('iconSize', null),
    }
}
