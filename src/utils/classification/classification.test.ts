import { describe, it, expect } from 'vitest'
import {
    classLabel,
    evaluateRules,
    matchClass,
    presetForValue,
} from './evaluate'
import {
    categoryClasses,
    equalIntervalClasses,
    sequentialColors,
} from './autoClasses'
import { planColourRule } from './colourRule'
import type {
    Classification,
    ClassificationClass,
} from '../../types/classification'
import type { LegendPreset } from '../../types/legend'

const cls = (
    position: number,
    patch: Partial<ClassificationClass>
): ClassificationClass => ({
    id: `c${position}`,
    presetId: `p${position}`,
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
    fallbackPresetId: 'grey',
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

describe('presetForValue', () => {
    it('falls back when nothing matches or the class has no preset', () => {
        expect(presetForValue(density, 'n/a')).toBe('grey')
        const noPreset = {
            ...density,
            classes: [cls(0, { presetId: null })],
        }
        expect(presetForValue(noPreset, 5)).toBe('grey')
        expect(
            presetForValue({ ...density, fallbackPresetId: null }, null)
        ).toBeNull()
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
    ])

    it('assigns every object of the rule’s type, fallback included', () => {
        const out = evaluateRules([density], objects, values)
        expect(Object.fromEntries(out)).toEqual({ a: 'p0', b: 'p2', c: 'grey' })
    })

    it('without a fallback, objects with no value are left alone', () => {
        const noFallback = { ...density, fallbackPresetId: null }
        const handPicked = [
            ...objects.slice(0, 2),
            { id: 'c', componentType: 'area', legendPresetId: 'mine' },
        ]
        expect(
            Object.fromEntries(evaluateRules([noFallback], handPicked, values))
        ).toEqual({ a: 'p0', b: 'p2' })
    })

    it('an object whose value went away is unbound from the rule’s presets only', () => {
        const noFallback = { ...density, fallbackPresetId: null }
        const wasClassed = [
            { id: 'c', componentType: 'area', legendPresetId: 'p1' },
        ]
        expect(
            Object.fromEntries(evaluateRules([noFallback], wasClassed, values))
        ).toEqual({ c: null })
    })

    it('a dataset-scoped rule only touches that import', () => {
        const scoped = { ...density, datasetId: 'ds' }
        expect(
            Object.fromEntries(evaluateRules([scoped], objects, values))
        ).toEqual({
            b: 'p2',
        })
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

describe('planColourRule', () => {
    const draft = {
        elementType: 'area' as const,
        propertyId: 'density',
        propertyName: 'density',
        kind: 'range' as const,
        classes: [
            { min: null, max: 400, value: null, colour: '#fee' },
            { min: 400, max: 800, value: null, colour: '#f88' },
            { min: 800, max: null, value: null, colour: '#800' },
        ],
        noDataColour: '#ccc',
    }

    it('a new rule creates one preset per class plus no-value', () => {
        const plan = planColourRule(draft, undefined, [])
        expect(plan.toCreate.map((c) => c.input.name)).toEqual([
            'density: < 400',
            'density: 400 – 800',
            'density: ≥ 800',
            'density: no value',
        ])
        expect(plan.toCreate[0]!.input.style.stroke).toBe('#fee')
        const rule = plan.build(['a', 'b', 'c', 'd'])
        expect(rule.classes.map((c) => c.presetId)).toEqual(['a', 'b', 'c'])
        expect(rule.fallbackPresetId).toBe('d')
    })

    it('an edit reuses presets slot by slot and retires the extras', () => {
        const preset = (id: string): LegendPreset => ({
            id,
            baseId: 'b',
            name: id,
            elementType: 'area',
            style: {},
            position: 0,
        })
        const existing = {
            ...density,
            classes: [
                cls(0, { presetId: 'p0' }),
                cls(1, { presetId: 'p1' }),
                cls(2, { presetId: 'p2' }),
                cls(3, { presetId: 'p3' }),
            ],
            fallbackPresetId: 'grey',
        }
        const live = ['p0', 'p1', 'p2', 'p3', 'grey'].map(preset)
        const plan = planColourRule(
            { ...draft, noDataColour: null },
            existing,
            live
        )
        expect(plan.toUpdate.map((u) => u.id)).toEqual(['p0', 'p1', 'p2'])
        expect(plan.toCreate).toHaveLength(0)
        expect(plan.toDelete.sort()).toEqual(['grey', 'p3'])
        expect(plan.build([]).fallbackPresetId).toBeNull()
    })
})
