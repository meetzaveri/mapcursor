import { describe, it, expect } from 'vitest'
import { classLabel, evaluateRules, matchClass } from './evaluate'
import {
    categoryClasses,
    equalIntervalClasses,
    sequentialColors,
} from './autoClasses'
import { buildRule } from './ruleDraft'
import {
    normalizeClassification,
    remapClassifications,
    ruleColumns,
    classColumns,
} from './classificationStore'
import { RULE_STYLES, stylesToRecordPatch } from './ruleStyles'
import { overlayOf, setOverlays, withOverlay } from './styleOverlay'
import type {
    Classification,
    ClassificationClass,
} from '../../types/classification'

const cls = (
    position: number,
    patch: Partial<ClassificationClass>
): ClassificationClass => ({
    id: `c${position}`,
    styleValue: `#00000${position}`,
    position,
    min: null,
    max: null,
    value: null,
    label: null,
    ...patch,
})

const density: Classification = {
    id: 'r1',
    baseId: 'b',
    propertyId: 'density',
    elementType: 'area',
    kind: 'range',
    styleKey: 'fillColor',
    fallbackValue: '#cccccc',
    datasetId: null,
    position: 0,
    createdBy: null,
    classes: [
        cls(0, { max: 400 }),
        cls(1, { min: 400, max: 800 }),
        cls(2, { min: 800 }),
    ],
}

describe('matchClass: ranges', () => {
    it('lower bound inclusive, upper exclusive', () => {
        expect(matchClass(density, 399.99)?.id).toBe('c0')
        expect(matchClass(density, 400)?.id).toBe('c1')
        expect(matchClass(density, 799)?.id).toBe('c1')
        expect(matchClass(density, 800)?.id).toBe('c2')
        expect(matchClass(density, 1e9)?.id).toBe('c2')
        expect(matchClass(density, -5)?.id).toBe('c0')
    })

    it('reads numeric text, ignores non-numbers', () => {
        expect(matchClass(density, '812')?.id).toBe('c2')
        expect(matchClass(density, 'n/a')).toBeNull()
        expect(matchClass(density, null)).toBeNull()
        expect(matchClass(density, undefined)).toBeNull()
    })

    it('a gap between classes matches nothing', () => {
        const gappy = {
            kind: 'range' as const,
            classes: [cls(0, { max: 10 }), cls(1, { min: 20 })],
        }
        expect(matchClass(gappy, 15)).toBeNull()
    })
})

describe('matchClass: categories', () => {
    const party = {
        kind: 'category' as const,
        classes: [
            cls(0, { value: 'BJP' }),
            cls(1, { value: 'INC' }),
            cls(2, { value: '7' }),
        ],
    }
    it('matches the exact text', () => {
        expect(matchClass(party, 'INC')?.id).toBe('c1')
        expect(matchClass(party, 'inc')).toBeNull()
        expect(matchClass(party, 7)?.id).toBe('c2')
    })
})

describe('evaluateRules', () => {
    const objects = [
        { id: 'a', componentType: 'area' },
        { id: 'b', componentType: 'area', datasetId: 'ds' },
        { id: 'c', componentType: 'area' },
        { id: 'r', componentType: 'route' },
    ]
    const values = new Map([
        [
            'density',
            new Map<string, unknown>([
                ['a', 100],
                ['b', 900],
            ]),
        ],
        ['kind', new Map<string, unknown>([['a', 'park']])],
    ])
    const stylesOf = (rules: Classification[]) =>
        Object.fromEntries(
            [...evaluateRules(rules, objects, values).overlays].map(
                ([id, o]) => [id, o.styles]
            )
        )
    const parks: Classification = {
        ...density,
        id: 'r2',
        propertyId: 'kind',
        kind: 'category',
        fallbackValue: null,
        position: 1,
        classes: [cls(9, { value: 'park', styleValue: '#00ff00' })],
    }

    it('styles every object of the rule’s type, fallback included', () => {
        expect(stylesOf([density])).toEqual({
            a: { fillColor: '#000000' },
            b: { fillColor: '#000002' },
            c: { fillColor: '#cccccc' },
        })
    })

    it('without a fallback, objects with no value are left alone', () => {
        expect(
            Object.keys(stylesOf([{ ...density, fallbackValue: null }]))
        ).toEqual(['a', 'b'])
    })

    it('a dataset-scoped rule only touches that import', () => {
        expect(
            Object.keys(stylesOf([{ ...density, datasetId: 'ds' }]))
        ).toEqual(['b'])
    })

    it('the lowest position wins a style, whatever the array order', () => {
        expect(stylesOf([parks, density]).a).toEqual({ fillColor: '#000000' })
        expect(stylesOf([density, { ...parks, position: -1 }]).a).toEqual({
            fillColor: '#00ff00',
        })
    })

    it('a match lower down beats a fallback higher up', () => {
        const top = {
            ...density,
            classes: [cls(0, { min: 5000 })],
        }
        const out = evaluateRules([top, parks], objects, values)
        expect(out.overlays.get('a')).toEqual({
            styles: { fillColor: '#00ff00' },
            ruleIds: { fillColor: 'r2' },
        })
        expect(out.overlays.get('c')?.styles).toEqual({ fillColor: '#cccccc' })
    })

    it('rules for different styles combine on one object', () => {
        const width: Classification = {
            ...parks,
            styleKey: 'strokeWidth',
            classes: [cls(9, { value: 'park', styleValue: 6 })],
        }
        expect(stylesOf([density, width]).a).toEqual({
            fillColor: '#000000',
            strokeWidth: 6,
        })
    })

    it('counts matches per class, and the unmatched per rule', () => {
        const { counts } = evaluateRules([density], objects, values)
        expect(Object.fromEntries(counts)).toEqual({ c0: 1, c2: 1, r1: 1 })
    })
})

describe('stored rules', () => {
    const row = { ...density, classes: [cls(0, { max: 1 })] }

    it('round-trips through the database columns', () => {
        const back = normalizeClassification({
            ...ruleColumns(density, 'b'),
            classes: classColumns(density, 'b'),
        })
        expect(back).toEqual(density)
    })

    it('drops a style the type does not have, or that is unknown', () => {
        expect(normalizeClassification({ ...row, styleKey: 'icon' })).toBeNull()
        expect(
            normalizeClassification({ ...row, styleKey: 'toString' })
        ).toBeNull()
        expect(
            normalizeClassification({ ...row, styleKey: undefined })
        ).toBeNull()
    })

    it.each([
        ['area', 'fillColor', 'url(https://x.test/a.svg#p)'],
        ['area', 'fillColor', { presetId: 'p' }],
        ['area', 'fillOpacity', 1.5],
        ['route', 'strokeWidth', '4'],
        ['route', 'strokeType', 'wavy'],
        ['point', 'radius', 0],
        ['point', 'radius', 5000],
        ['point', 'icon', '"><script>'],
    ])('%s %s refuses %j', (elementType, styleKey, styleValue) => {
        const rule = normalizeClassification({
            ...row,
            elementType,
            styleKey,
            fallbackValue: styleValue,
            classes: [{ ...cls(0, {}), styleValue }],
        })
        expect(rule?.fallbackValue).toBeNull()
        expect(rule?.classes[0]?.styleValue).toBeNull()
    })

    it('a radius map takes a radius in metres that a point could not', () => {
        const rule = normalizeClassification({
            ...row,
            elementType: 'circle',
            styleKey: 'radius',
            fallbackValue: 5000,
        })
        expect(rule?.fallbackValue).toBe(5000)
    })

    it('moves onto another base’s properties, or is left behind', () => {
        let n = 0
        const move = (map: Map<string, string>) =>
            remapClassifications([density], {
                baseId: 'new',
                propertyIdMap: map,
                newId: () => `n${n++}`,
            })
        const [moved] = move(new Map([['density', 'other']]))
        expect(moved).toMatchObject({
            id: 'n0',
            baseId: 'new',
            propertyId: 'other',
        })
        expect(moved!.classes.map((c) => c.id)).toEqual(['n1', 'n2', 'n3'])
        expect(move(new Map())).toEqual([])
    })
})

describe('the overlay', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const area: any = { id: 'a', componentType: 'area', stroke: '#111111' }

    it('sits on top of the record without changing it', () => {
        const before = structuredClone(area)
        const on = new Map([
            [
                'a',
                { styles: { strokeWidth: 9 }, ruleIds: { strokeWidth: 'r' } },
            ],
        ])
        expect([...setOverlays(on, null)]).toEqual(['a'])
        expect(withOverlay(area).linewidth).toBe(9)
        expect(area).toEqual(before)
        expect([...setOverlays(new Map(on), null)]).toEqual([])
        expect([...setOverlays(new Map(), null)]).toEqual(['a'])
        expect(withOverlay(area)).toBe(area)
        expect(overlayOf('a')).toBeUndefined()
    })

    it('an outline rule leaves the fill it used to share alone', () => {
        expect(
            stylesToRecordPatch(area, { strokeColor: '#ff0000' }, null)
        ).toEqual({ stroke: '#ff0000', fillColor: '#111111' })
    })

    it('radius is px for a point, metres for a radius map', () => {
        expect(
            stylesToRecordPatch({ componentType: 'point' }, { radius: 12 }, 2)
        ).toEqual({ pointRadius: 12 })
        expect(
            stylesToRecordPatch({ componentType: 'circle' }, { radius: 12 }, 2)
        ).toEqual({ width: 48, height: 48 })
    })

    it('knows exactly the styles the database allows', () => {
        const allowed = (type: string) =>
            Object.entries(RULE_STYLES)
                .filter(([, s]) =>
                    (s.types as readonly string[]).includes(type)
                )
                .map(([k]) => k)
                .sort()
        const disc = [
            'borderColor',
            'borderWidth',
            'fillColor',
            'icon',
            'iconSize',
            'opacity',
            'radius',
        ]
        expect(allowed('point')).toEqual(disc)
        expect(allowed('circle')).toEqual(disc)
        expect(allowed('route')).toEqual([
            'strokeColor',
            'strokeOpacity',
            'strokeType',
            'strokeWidth',
        ])
        expect(allowed('area')).toEqual([
            'fillColor',
            'fillOpacity',
            'fillType',
            'strokeColor',
            'strokeOpacity',
            'strokeType',
            'strokeWidth',
        ])
    })
})

describe('classLabel', () => {
    it('describes open and closed ranges, and categories', () => {
        expect(classLabel('range', cls(0, { max: 400 }))).toBe('< 400')
        expect(classLabel('range', cls(1, { min: 400, max: 800 }))).toBe(
            '400 – 800'
        )
        expect(classLabel('range', cls(2, { min: 800 }))).toBe('≥ 800')
        expect(classLabel('category', cls(0, { value: 'BJP' }))).toBe('BJP')
        expect(classLabel('range', cls(0, { max: 1, label: 'Sparse' }))).toBe(
            'Sparse'
        )
    })
})

describe('auto classes', () => {
    it('equal intervals are open-ended at both ends and contiguous', () => {
        const classes = equalIntervalClasses([46, 120, 500, 890], 3)
        expect(classes).toHaveLength(3)
        expect(classes[0]).toMatchObject({ min: null })
        expect(classes[2]).toMatchObject({ max: null })
        expect(classes[0]!.max).toBe(classes[1]!.min)
        expect(classes[1]!.max).toBe(classes[2]!.min)
        expect(classes[0]!.max).toBe(327)
    })

    it('a single distinct value gives one catch-all class', () => {
        expect(equalIntervalClasses([5, 5, 5], 4)).toHaveLength(1)
        expect(equalIntervalClasses([], 4)).toHaveLength(0)
    })

    it('categories are distinct, most common first', () => {
        const classes = categoryClasses(['INC', 'BJP', 'BJP', null, '', 'AAP'])
        expect(classes.map((c) => c.value)).toEqual(['BJP', 'AAP', 'INC'])
    })

    it('sequential colours go light to dark', () => {
        const ramp = sequentialColors(3)
        expect(ramp).toHaveLength(3)
        expect(new Set(ramp).size).toBe(3)
    })
})

describe('buildRule', () => {
    const draft = {
        id: null,
        elementType: 'area' as const,
        propertyId: 'density',
        kind: 'range' as const,
        classes: [
            { min: null, max: 400, value: null, styleValue: '#fee' },
            { min: 400, max: null, value: null, styleValue: '#800' },
        ],
        styleKey: 'fillColor' as const,
        fallbackValue: '#ccc',
    }

    it('holds the values itself', () => {
        const rule = buildRule(draft, undefined)
        expect(rule).toMatchObject({
            styleKey: 'fillColor',
            fallbackValue: '#ccc',
            datasetId: null,
        })
        expect(rule.classes.map((c) => c.styleValue)).toEqual(['#fee', '#800'])
    })

    it('keeps an edited rule’s scope', () => {
        const rule = buildRule(
            {
                ...draft,
                elementType: 'route',
                styleKey: 'strokeColor',
                fallbackValue: null,
            },
            { ...density, datasetId: 'ds' }
        )
        expect(rule).toMatchObject({
            styleKey: 'strokeColor',
            fallbackValue: null,
            datasetId: 'ds',
        })
    })
})
