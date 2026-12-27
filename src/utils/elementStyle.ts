import {
    POINT_BORDER_COLOR,
    POINT_BORDER_WIDTH,
    POINT_RADIUS,
} from '../constants/misc'
import { strokeToAreaFill } from './misc'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RecordLike = any

// Nullable columns: null means "looks as it did before the column existed".
export const ELEMENT_STYLE_KEYS = [
    'fillColor',
    'strokeOpacity',
    'borderColor',
    'borderWidth',
    'pointRadius',
    'icon',
    'iconSize',
] as const

export type ElementStyleKey = (typeof ELEMENT_STYLE_KEYS)[number]

const STYLE_KEY_TYPES: Record<ElementStyleKey, readonly string[]> = {
    fillColor: ['area'],
    strokeOpacity: ['area', 'route'],
    borderColor: ['point', 'circle'],
    borderWidth: ['point', 'circle'],
    pointRadius: ['point'],
    icon: ['point', 'circle'],
    iconSize: ['point', 'circle'],
}

const PAINTED_TYPES: ReadonlySet<string> = new Set([
    'point',
    'area',
    'route',
    'circle',
])

export const POINT_RADIUS_RANGE = { min: 4, max: 40 } as const
export const ICON_SIZE_RANGE = { min: 6, max: 64 } as const
const CIRCLE_ICON_SIZE = 24
export const ICON_LAYER_FLAG = '__mcIcon'
const POINT_ICON_RATIO = 1.4
const ICON_NAME_RE = /^[A-Za-z0-9_-]{1,64}$/

export function getIconLayer(group: RecordLike): RecordLike | null {
    return (
        group?.children?.find((c: RecordLike) => c?.[ICON_LAYER_FLAG]) ?? null
    )
}

export function isPaintedType(type: unknown): boolean {
    return PAINTED_TYPES.has(type as string)
}

export function isElementStyleKey(key: string): key is ElementStyleKey {
    return key in STYLE_KEY_TYPES
}

export function supportsStyleKey(type: unknown, key: ElementStyleKey): boolean {
    return STYLE_KEY_TYPES[key].includes(type as string)
}

export function pickElementStyle(
    record: RecordLike
): Partial<Record<ElementStyleKey, string | number>> {
    const out: Partial<Record<ElementStyleKey, string | number>> = {}
    ELEMENT_STYLE_KEYS.forEach((key) => {
        const value = record?.[key]
        if (value !== null && value !== undefined) out[key] = value
    })
    return out
}

const numberOr = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback

export function strokeOpacityOf(record: RecordLike): number {
    return Math.min(Math.max(numberOr(record?.strokeOpacity, 1), 0), 1)
}

export function strokePaint(record: RecordLike, stroke: string): string {
    const alpha = strokeOpacityOf(record)
    return alpha === 1 ? stroke : strokeToAreaFill(stroke, alpha)
}

export function pointRadiusOf(record: RecordLike): number {
    const radius = numberOr(record?.pointRadius, POINT_RADIUS)
    return radius > 0 ? radius : POINT_RADIUS
}

export function borderWidthOf(record: RecordLike): number {
    const fallback = record?.componentType === 'circle' ? 0 : POINT_BORDER_WIDTH
    return Math.max(numberOr(record?.borderWidth, fallback), 0)
}

export function borderColorOf(record: RecordLike): string {
    if (record?.borderColor) return record.borderColor
    return record?.componentType === 'circle'
        ? record?.fill || '#3A342C'
        : POINT_BORDER_COLOR
}

export function isIconName(value: unknown): value is string {
    return typeof value === 'string' && ICON_NAME_RE.test(value)
}

export function iconOf(record: RecordLike): string | null {
    return isIconName(record?.icon) ? record.icon : null
}

export function iconSizeOf(record: RecordLike): number {
    const fallback =
        record?.componentType === 'circle'
            ? CIRCLE_ICON_SIZE
            : Math.round(pointRadiusOf(record) * POINT_ICON_RATIO)
    const size = numberOr(record?.iconSize, fallback)
    return size > 0 ? size : fallback
}

function luminanceOf(colour: string): number | null {
    const rgba = /^rgba\((\d+),(\d+),(\d+),1\)$/.exec(
        strokeToAreaFill(colour, 1)
    )
    if (!rgba) return null
    const [r, g, b] = [rgba[1], rgba[2], rgba[3]].map(Number) as [
        number,
        number,
        number,
    ]
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

export function contrastColour(background: string): string {
    const luminance = luminanceOf(background)
    return luminance !== null && luminance > 0.7 ? '#1F1B16' : '#fff'
}
