import { describe, expect, it } from 'vitest'
import { defaultFallbackValue, defaultStyleValues } from './autoStyles'
import { parseStyleValue, ruleStyleKeysFor } from './ruleStyles'
import { LEGEND_PRESET_TYPES } from '../../types/legend'
import iconPaths from '../mapIcons/iconData'

const seeds = LEGEND_PRESET_TYPES.flatMap((elementType) =>
    ruleStyleKeysFor(elementType).map((styleKey) => ({ elementType, styleKey }))
)

describe('starting values for a new rule', () => {
    it.each(seeds)('$elementType $styleKey are all valid', (seed) => {
        const values = (['range', 'category'] as const).flatMap((kind) =>
            [1, 3, 12].flatMap((n) => defaultStyleValues(seed, kind, n))
        )
        ;[...values, defaultFallbackValue(seed)].forEach((v) =>
            expect(parseStyleValue(seed.elementType, seed.styleKey, v)).toBe(v)
        )
    })

    it.each(seeds)('$elementType $styleKey differ between classes', (seed) => {
        const values = defaultStyleValues(seed, 'range', 3)
        expect(new Set(values).size).toBe(3)
    })

    it('only uses icons that exist', () => {
        const seed = { elementType: 'point', styleKey: 'icon' } as const
        ;[
            ...defaultStyleValues(seed, 'category', 12),
            defaultFallbackValue(seed),
        ].forEach((name) => expect(iconPaths).toHaveProperty([String(name)]))
    })

    it('sizes a radius map around the ones already drawn', () => {
        expect(
            defaultStyleValues(
                {
                    elementType: 'circle',
                    styleKey: 'radius',
                    typicalRadius: 100,
                },
                'range',
                3
            )
        ).toEqual([50, 130, 200])
    })
})
