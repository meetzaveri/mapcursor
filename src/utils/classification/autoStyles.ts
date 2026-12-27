import { AREA_FILL_TYPES } from '../areaFill'
import { categoricalColors, sequentialColors } from './autoClasses'
import type { ClassificationKind } from '../../types/classification'
import type { LegendPresetType } from '../../types/legend'
import type { RuleStyleKey, StyleValue } from './ruleStyles'

export const NO_DATA_COLOUR = '#BDBDBD'
const FALLBACK_RADIUS_M = 500

const STROKE_TYPES = ['solid', 'dashed', 'dotted']
const ICONS = [
    'marker',
    'star',
    'square',
    'triangle',
    'diamond',
    'heart',
    'home',
    'park',
    'shop',
    'school',
    'hospital',
    'cafe',
]

export interface StyleSeed {
    elementType: LegendPresetType
    styleKey: RuleStyleKey
    // The radius, in metres, that this map's radius maps tend to have.
    typicalRadius?: number | null
}

const cycle = (options: readonly string[], count: number): string[] =>
    Array.from({ length: count }, (_, i) => options[i % options.length]!)

const twoDigits = (n: number): number => Number(n.toPrecision(2))

function numberRange(seed: StyleSeed): [number, number] {
    switch (seed.styleKey) {
        case 'strokeWidth':
            return [2, 8]
        case 'borderWidth':
            return [1, 6]
        case 'iconSize':
            return [12, 28]
        case 'radius': {
            if (seed.elementType === 'point') return [6, 20]
            const typical = seed.typicalRadius || FALLBACK_RADIUS_M
            return [typical / 2, typical * 2]
        }
        default:
            return [0.3, 1]
    }
}

function numberSteps(seed: StyleSeed, count: number): number[] {
    const [low, high] = numberRange(seed)
    const isMetres = seed.styleKey === 'radius' && seed.elementType === 'circle'
    return Array.from({ length: count }, (_, i) => {
        const at = count === 1 ? 0.5 : i / (count - 1)
        const value = low + (high - low) * at
        if (isMetres) return twoDigits(value)
        return high <= 1 ? Math.round(value * 100) / 100 : Math.round(value)
    })
}

// A starting value per class, spread so that the classes can be told apart.
export function defaultStyleValues(
    seed: StyleSeed,
    kind: ClassificationKind,
    count: number
): StyleValue[] {
    switch (seed.styleKey) {
        case 'fillColor':
        case 'strokeColor':
        case 'borderColor':
            return kind === 'range'
                ? sequentialColors(count)
                : categoricalColors(count)
        case 'fillType':
            return cycle(AREA_FILL_TYPES, count)
        case 'strokeType':
            return cycle(STROKE_TYPES, count)
        case 'icon':
            return cycle(ICONS, count)
        default:
            return numberSteps(seed, count)
    }
}

export function defaultFallbackValue(seed: StyleSeed): StyleValue {
    if (seed.styleKey === 'icon') return 'circle'
    const [first] = defaultStyleValues(seed, 'range', 2)
    return /Color$/.test(seed.styleKey) ? NO_DATA_COLOUR : first!
}
