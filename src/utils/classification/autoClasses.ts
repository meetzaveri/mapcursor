import type { ClassificationClass } from '../../types/classification'

export const MAX_CATEGORY_CLASSES = 12

// Light → dark, readable on the light basemap.
const SEQUENTIAL = [
    '#FCBBA1',
    '#FC9272',
    '#FB6A4A',
    '#DE2D26',
    '#A50F15',
    '#67000D',
]
const CATEGORICAL = [
    '#4E79A7',
    '#F28E2B',
    '#E15759',
    '#76B7B2',
    '#59A14F',
    '#EDC948',
    '#B07AA1',
    '#FF9DA7',
    '#9C755F',
    '#BAB0AC',
    '#1F77B4',
    '#2CA02C',
]

export function sequentialColors(count: number): string[] {
    if (count <= 0) return []
    if (count === 1) return [SEQUENTIAL[3]!]
    return Array.from({ length: count }, (_, i) => {
        const at = Math.round((i * (SEQUENTIAL.length - 1)) / (count - 1))
        return SEQUENTIAL[at]!
    })
}

export function categoricalColors(count: number): string[] {
    return Array.from(
        { length: count },
        (_, i) => CATEGORICAL[i % CATEGORICAL.length]!
    )
}

function niceRound(value: number, span: number): number {
    if (span <= 0) return value
    const digits = Math.max(0, 2 - Math.floor(Math.log10(span)))
    const f = 10 ** digits
    return Math.round(value * f) / f
}

type NewClass = Omit<ClassificationClass, 'id'>

// Equal intervals over the data's range. The first and last classes are
// open-ended, so values added later still land in a class.
export function equalIntervalClasses(
    values: readonly number[],
    count: number
): NewClass[] {
    const finite = values.filter((v) => Number.isFinite(v))
    if (finite.length === 0 || count < 1) return []
    const min = Math.min(...finite)
    const max = Math.max(...finite)
    const span = max - min
    if (span === 0 || count === 1) {
        return [
            {
                presetId: null,
                position: 0,
                min: null,
                max: null,
                value: null,
                label: null,
            },
        ]
    }
    const breaks: number[] = []
    for (let i = 1; i < count; i++) {
        const b = niceRound(min + (span * i) / count, span)
        if (breaks.length === 0 || b > breaks[breaks.length - 1]!)
            breaks.push(b)
    }
    return [null, ...breaks].map((lower, i) => ({
        presetId: null,
        position: i,
        min: lower,
        max: breaks[i] ?? null,
        value: null,
        label: null,
    }))
}

export function categoryClasses(values: readonly unknown[]): NewClass[] {
    const counts = new Map<string, number>()
    values.forEach((v) => {
        if (v === null || v === undefined) return
        const text = typeof v === 'string' ? v : String(v)
        if (text.trim() === '') return
        counts.set(text, (counts.get(text) ?? 0) + 1)
    })
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, MAX_CATEGORY_CLASSES)
        .map(([value], position) => ({
            presetId: null,
            position,
            min: null,
            max: null,
            value,
            label: null,
        }))
}
