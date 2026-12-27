import { areaFillTypeToDb, areaOpacityOf } from '../utils/areaFill'
import { ELEMENT_STYLE_KEYS, isElementStyleKey } from '../utils/elementStyle'
import type { ElementStyleKey } from '../utils/elementStyle'

export type LegendPresetType = 'point' | 'area' | 'route' | 'circle'

export const LEGEND_PRESET_TYPES: readonly LegendPresetType[] = [
    'point',
    'area',
    'route',
    'circle',
]

export const LEGEND_TYPE_LABELS: Record<LegendPresetType, string> = {
    point: 'Point',
    area: 'Area',
    route: 'Route',
    circle: 'Radius Map',
}

export function isLegendPresetType(
    value: string | null | undefined
): value is LegendPresetType {
    return LEGEND_PRESET_TYPES.includes(value as LegendPresetType)
}

export type LegendStyleKey =
    | 'fill'
    | 'stroke'
    | 'linewidth'
    | 'strokeType'
    | 'fillType'
    | 'opacity'
    | ElementStyleKey

export interface LegendPresetStyle {
    fill?: string
    stroke?: string
    linewidth?: number
    strokeType?: string | null
    fillType?: string | null
    opacity?: number | null
    fillColor?: string | null
    strokeOpacity?: number | null
    borderColor?: string | null
    borderWidth?: number | null
    pointRadius?: number | null
    icon?: string | null
    iconSize?: number | null
}

export const PRESET_STYLE_KEYS: Record<
    LegendPresetType,
    readonly LegendStyleKey[]
> = {
    point: [
        'fill',
        'pointRadius',
        'borderColor',
        'borderWidth',
        'icon',
        'iconSize',
        'opacity',
    ],
    area: [
        'stroke',
        'linewidth',
        'strokeType',
        'strokeOpacity',
        'fillColor',
        'fillType',
        'opacity',
    ],
    route: ['stroke', 'linewidth', 'strokeType', 'strokeOpacity'],
    circle: [
        'fill',
        'borderColor',
        'borderWidth',
        'icon',
        'iconSize',
        'opacity',
    ],
}

export const LEGEND_STYLE_KEYS: ReadonlySet<string> = new Set<string>([
    'fill',
    'stroke',
    'linewidth',
    'strokeType',
    'fillType',
    'opacity',
    ...ELEMENT_STYLE_KEYS,
])

export interface LegendPreset {
    id: string
    baseId: string | null
    name: string
    elementType: LegendPresetType
    style: LegendPresetStyle
    position: number
    createdBy?: string | null
}

export function presetStylePatch(
    preset: Pick<LegendPreset, 'elementType' | 'style'>
): Record<string, unknown> {
    const keys = PRESET_STYLE_KEYS[preset.elementType]
    const patch: Record<string, unknown> = {}
    keys.forEach((key) => {
        const value = preset.style[key]
        if (key === 'fillType') {
            patch.fillType = areaFillTypeToDb(value)
            return
        }
        if (isElementStyleKey(key)) {
            patch[key] = value ?? null
            return
        }
        if (key === 'opacity' && preset.elementType === 'area') {
            patch.opacity = areaOpacityOf({ opacity: value })
            return
        }
        if (value === undefined) return
        patch[key] = value
    })
    if (patch.fill !== undefined) patch.stroke = patch.fill
    return patch
}
