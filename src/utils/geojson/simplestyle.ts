import { areaOpacityOf } from '../areaFill'
import { isIconName } from '../elementStyle'
import type { ComponentRecord } from '../../types/base'

export type EditorObjectType = 'point' | 'area' | 'route' | 'circle'

export const EDITOR_OBJECT_TYPES: ReadonlySet<string> =
    new Set<EditorObjectType>(['point', 'area', 'route', 'circle'])

// simplestyle-spec keys. They describe the object's look, so they are never
// meta properties, whatever type the feature turns out to be.
export const STYLE_KEYS: ReadonlySet<string> = new Set([
    'marker-color',
    'marker-symbol',
    'stroke',
    'stroke-width',
    'stroke-opacity',
    'fill',
    'fill-opacity',
])

export const RADIUS_KEY = 'radius'

const COLOUR_RE = /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|hsl)a?\([\d\s.,%]+\))$/i
const MAX_LINEWIDTH = 100

export function isStyleKey(key: string, type: EditorObjectType): boolean {
    return STYLE_KEYS.has(key) || (type === 'circle' && key === RADIUS_KEY)
}

export function styleProperties(
    record: ComponentRecord,
    unitsPerMeter: number
): Record<string, unknown> {
    switch (record.componentType) {
        case 'point':
            return {
                'marker-color': record.fill,
                ...(record.icon ? { 'marker-symbol': record.icon } : {}),
                ...borderProperties(record),
            }
        case 'circle':
            return {
                [RADIUS_KEY]: roundMeters(
                    (record.width ?? 0) / 2 / unitsPerMeter
                ),
                fill: record.fill,
                'fill-opacity': record.opacity ?? 1,
                ...(record.icon ? { 'marker-symbol': record.icon } : {}),
                ...borderProperties(record),
            }
        case 'area':
            return {
                stroke: record.stroke,
                'stroke-width': record.linewidth,
                ...strokeOpacityProperties(record),
                ...(record.fillColor ? { fill: record.fillColor } : {}),
                'fill-opacity': areaOpacityOf(record),
            }
        case 'route':
            return {
                stroke: record.stroke,
                'stroke-width': record.linewidth,
                ...strokeOpacityProperties(record),
            }
        default:
            return {}
    }
}

// Written only when set, so an untouched object's text stays short.
const borderProperties = (
    record: ComponentRecord
): Record<string, unknown> => ({
    ...(record.borderColor ? { stroke: record.borderColor } : {}),
    ...(typeof record.borderWidth === 'number'
        ? { 'stroke-width': record.borderWidth }
        : {}),
})

const strokeOpacityProperties = (
    record: ComponentRecord
): Record<string, unknown> =>
    typeof record.strokeOpacity === 'number'
        ? { 'stroke-opacity': record.strokeOpacity }
        : {}

const roundMeters = (m: number): number => Math.round(m * 100) / 100

export type StylePatchResult =
    { ok: true; patch: Partial<ComponentRecord> } | { ok: false; error: string }

function colour(value: unknown, key: string): string | { error: string } {
    if (typeof value === 'string' && COLOUR_RE.test(value.trim()))
        return value.trim()
    return { error: `"${key}" must be a colour, like "#A32D2D".` }
}

function fraction(value: unknown, key: string): number | { error: string } {
    if (typeof value === 'number' && value >= 0 && value <= 1) return value
    return { error: `"${key}" must be a number from 0 to 1.` }
}

// Only keys present in `style` are written: a missing key keeps the
// object's current look rather than resetting it. `whole` is the feature's
// full style when `style` is just the changed part: an area's `fill` colours
// the outline too, but only if the feature has no `stroke` of its own.
export function stylePatch(
    type: EditorObjectType,
    style: Record<string, unknown>,
    unitsPerMeter: number,
    whole: Record<string, unknown> = style
): StylePatchResult {
    const patch: Partial<ComponentRecord> = {}
    const has = (k: string): boolean =>
        style[k] !== undefined && style[k] !== null
    const fail = (error: string): StylePatchResult => ({ ok: false, error })

    const takeColour = (
        key: string,
        field: 'fill' | 'stroke' | 'fillColor' | 'borderColor'
    ): string | null => {
        if (!has(key)) return null
        const c = colour(style[key], key)
        if (typeof c !== 'string') return c.error
        patch[field] = c
        return null
    }
    const takeFraction = (
        key: string,
        field: 'opacity' | 'strokeOpacity'
    ): string | null => {
        if (!has(key)) return null
        const o = fraction(style[key], key)
        if (typeof o !== 'number') return o.error
        patch[field] = o
        return null
    }
    const takeOpacity = (): string | null =>
        takeFraction('fill-opacity', 'opacity')
    const takeStrokeOpacity = (): string | null =>
        takeFraction('stroke-opacity', 'strokeOpacity')
    const takeIcon = (): string | null => {
        if (!has('marker-symbol')) return null
        const icon = style['marker-symbol']
        if (icon !== '' && !isIconName(icon)) {
            return '"marker-symbol" must be an icon name, like "cafe".'
        }
        patch.icon = icon === '' ? null : (icon as string)
        return null
    }
    const takeWidth = (
        field: 'linewidth' | 'borderWidth' = 'linewidth'
    ): string | null => {
        if (!has('stroke-width')) return null
        const w = style['stroke-width']
        const tooSmall =
            typeof w === 'number' && (field === 'borderWidth' ? w < 0 : w <= 0)
        if (typeof w !== 'number' || tooSmall || !(w <= MAX_LINEWIDTH)) {
            return `"stroke-width" must be a number from 0 to ${MAX_LINEWIDTH}.`
        }
        patch[field] = w
        return null
    }

    const hasOwnStroke = whole.stroke !== undefined && whole.stroke !== null
    const errors: (string | null)[] = []
    switch (type) {
        case 'point':
            errors.push(
                takeColour('marker-color', 'fill'),
                takeIcon(),
                takeColour('stroke', 'borderColor'),
                takeWidth('borderWidth')
            )
            break
        case 'circle': {
            errors.push(
                takeColour('fill', 'fill'),
                takeOpacity(),
                takeIcon(),
                takeColour('stroke', 'borderColor'),
                takeWidth('borderWidth')
            )
            if (has(RADIUS_KEY)) {
                const r = style[RADIUS_KEY]
                if (typeof r !== 'number' || !(r > 0)) {
                    errors.push(
                        `"${RADIUS_KEY}" must be a distance in metres, above 0.`
                    )
                } else {
                    patch.width = patch.height = r * 2 * unitsPerMeter
                }
            }
            break
        }
        case 'area':
            errors.push(
                takeColour(hasOwnStroke ? 'stroke' : 'fill', 'stroke'),
                hasOwnStroke ? takeColour('fill', 'fillColor') : null,
                takeWidth(),
                takeOpacity(),
                takeStrokeOpacity()
            )
            break
        case 'route':
            errors.push(
                takeColour('stroke', 'stroke'),
                takeWidth(),
                takeStrokeOpacity()
            )
            break
    }
    const error = errors.find((e) => e !== null)
    return error ? fail(error) : { ok: true, patch }
}

export function splitStyle(
    type: EditorObjectType,
    properties: Record<string, unknown>
): { style: Record<string, unknown>; rest: Record<string, unknown> } {
    const style: Record<string, unknown> = {}
    const rest: Record<string, unknown> = {}
    Object.entries(properties).forEach(([k, v]) => {
        if (isStyleKey(k, type)) style[k] = v
        else rest[k] = v
    })
    return { style, rest }
}
