import { areaOpacityOf } from '../areaFill'
import type { ComponentRecord } from '../../types/base'

export type EditorObjectType = 'point' | 'area' | 'route' | 'circle'

export const EDITOR_OBJECT_TYPES: ReadonlySet<string> =
    new Set<EditorObjectType>(['point', 'area', 'route', 'circle'])

// simplestyle-spec keys. They describe the object's look, so they are never
// meta properties, whatever type the feature turns out to be.
export const STYLE_KEYS: ReadonlySet<string> = new Set([
    'marker-color',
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
            return { 'marker-color': record.fill }
        case 'circle':
            return {
                [RADIUS_KEY]: roundMeters(
                    (record.width ?? 0) / 2 / unitsPerMeter
                ),
                fill: record.fill,
                'fill-opacity': record.opacity ?? 1,
            }
        case 'area':
            return {
                stroke: record.stroke,
                'stroke-width': record.linewidth,
                'fill-opacity': areaOpacityOf(record),
            }
        case 'route':
            return { stroke: record.stroke, 'stroke-width': record.linewidth }
        default:
            return {}
    }
}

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
// object's current look rather than resetting it.
export function stylePatch(
    type: EditorObjectType,
    style: Record<string, unknown>,
    unitsPerMeter: number
): StylePatchResult {
    const patch: Partial<ComponentRecord> = {}
    const has = (k: string): boolean =>
        style[k] !== undefined && style[k] !== null
    const fail = (error: string): StylePatchResult => ({ ok: false, error })

    const takeColour = (
        key: string,
        field: 'fill' | 'stroke'
    ): string | null => {
        if (!has(key)) return null
        const c = colour(style[key], key)
        if (typeof c !== 'string') return c.error
        patch[field] = c
        return null
    }
    const takeOpacity = (): string | null => {
        if (!has('fill-opacity')) return null
        const o = fraction(style['fill-opacity'], 'fill-opacity')
        if (typeof o !== 'number') return o.error
        patch.opacity = o
        return null
    }
    const takeWidth = (): string | null => {
        if (!has('stroke-width')) return null
        const w = style['stroke-width']
        if (typeof w !== 'number' || !(w > 0) || w > MAX_LINEWIDTH) {
            return `"stroke-width" must be a number from 0 to ${MAX_LINEWIDTH}.`
        }
        patch.linewidth = w
        return null
    }

    const errors: (string | null)[] = []
    switch (type) {
        case 'point':
            errors.push(takeColour('marker-color', 'fill'))
            break
        case 'circle': {
            errors.push(takeColour('fill', 'fill'), takeOpacity())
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
                takeColour(has('stroke') ? 'stroke' : 'fill', 'stroke'),
                takeWidth(),
                takeOpacity()
            )
            break
        case 'route':
            errors.push(takeColour('stroke', 'stroke'), takeWidth())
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
