import { readdirSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import Two from 'two.js'

import DiscFactory, { getDisc } from '../factory/disc'
import { getIconLayer, contrastColour } from './elementStyle'
import { paintElement } from './elementPaint'
import { groupStylePatch, groupStyleValue } from './groupElementStyle'
import { cloneElementData } from './canvasUtils'
import { stylePatch, styleProperties } from './geojson/simplestyle'
import { toComponentColumns } from './componentColumns'
import { presetStylePatch } from '../types/legend'
import iconPaths from './mapIcons/iconData'
import { iconLabel, searchIcons } from './mapIcons/iconLibrary'
import type { ComponentRecord } from '../types/base'

const rec = (extra: object): ComponentRecord =>
    ({ id: 'x', metadata: null, ...extra }) as unknown as ComponentRecord

const makeTwo = () => ({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    makeGroup: () => new (Two as any).Group(),
    scene: { scale: 1 },
    bind: () => {},
    update: () => {},
})

const paintedPath = (record: ComponentRecord, camera = 1) => {
    const path = { fill: '', stroke: '', linewidth: 0, dashes: [] as number[] }
    paintElement(makeTwo(), { children: [path] }, record, camera)
    return path
}

describe('a record from before the new columns', () => {
    it('paints a point exactly as the factory does', () => {
        const two = makeTwo()
        const record = rec({
            componentType: 'point',
            fill: '#FF5630',
            stroke: '#FF5630',
            linewidth: 3,
        })
        const { group } = new DiscFactory(
            two,
            0,
            0,
            record as never
        ).createElement()
        const look = () =>
            Array.from(
                group.children as ArrayLike<Record<string, unknown>>
            ).map((c) => [c.radius, c.fill, c.stroke, c.linewidth, c.opacity])
        const before = look()
        paintElement(two, group, record)
        expect(look()).toEqual(before)
        expect(getIconLayer(group)).toBeNull()
    })

    it('keeps an area’s fill derived from its outline, ignoring `fill`', () => {
        const path = paintedPath(
            rec({
                componentType: 'area',
                fill: 'transparent',
                stroke: '#A32D2D',
                linewidth: 2,
            })
        )
        expect(path.fill).toBe('rgba(163,45,45,0.5)')
        expect(path.stroke).toBe('#A32D2D')
    })

    it('keeps a radius map borderless', () => {
        const disc = { fill: '', stroke: '', linewidth: 9, opacity: 1 }
        paintElement(
            makeTwo(),
            { children: [disc] },
            rec({ componentType: 'circle', fill: '#A32D2D', opacity: 0.5 }),
            0.01
        )
        expect(disc).toMatchObject({
            fill: '#A32D2D',
            stroke: '#A32D2D',
            linewidth: 0,
            opacity: 0.5,
        })
    })
})

describe('paintElement', () => {
    it('separates an area’s fill and outline', () => {
        const path = paintedPath(
            rec({
                componentType: 'area',
                stroke: '#000000',
                fillColor: '#00FF00',
                opacity: 0.8,
                strokeOpacity: 0.25,
            })
        )
        expect(path.fill).toBe('rgba(0,255,0,0.8)')
        expect(path.stroke).toBe('rgba(0,0,0,0.25)')
    })

    it('sizes and borders a point, and adds then removes its icon', () => {
        const two = makeTwo()
        const record = rec({
            componentType: 'point',
            fill: '#FFFFFF',
            pointRadius: 14,
            borderColor: '#112233',
            borderWidth: 4,
            icon: 'cafe',
        })
        const { group } = new DiscFactory(
            two,
            0,
            0,
            record as never
        ).createElement()
        paintElement(two, group, record)
        expect(getDisc(group)).toMatchObject({
            radius: 14,
            stroke: '#112233',
            linewidth: 4,
        })
        expect(getIconLayer(group)).not.toBeNull()
        paintElement(two, group, { ...record, icon: null })
        expect(getIconLayer(group)).toBeNull()
    })
})

describe('contrastColour', () => {
    it('is dark on light fills and white otherwise', () => {
        expect(contrastColour('#FFFFFF')).toBe('#1F1B16')
        expect(contrastColour('#A32D2D')).toBe('#fff')
        expect(contrastColour('red')).toBe('#fff')
    })
})

describe('group edits', () => {
    it('route each key to the members it means something for', () => {
        const area = rec({ componentType: 'area', stroke: '#111111' })
        const point = rec({ componentType: 'point', fill: '#222222' })
        expect(groupStylePatch(area, 'fill', '#0F0')).toEqual({
            fillColor: '#0F0',
        })
        expect(groupStylePatch(point, 'fill', '#0F0')).toEqual({
            fill: '#0F0',
            stroke: '#0F0',
        })
        expect(groupStylePatch(point, 'strokeOpacity', 0.5)).toBeNull()
        expect(groupStylePatch(area, 'icon', 'cafe')).toBeNull()
        expect(groupStyleValue(area, 'fill')).toBe('#111111')
        expect(groupStyleValue(area, 'pointRadius')).toBeUndefined()
    })
})

describe('the new columns travel with the object', () => {
    const styled = rec({
        componentType: 'point',
        pointRadius: 12,
        icon: 'cafe',
        iconSize: 20,
        borderColor: '#123456',
        borderWidth: 0,
    })
    const columns = {
        pointRadius: 12,
        icon: 'cafe',
        iconSize: 20,
        borderColor: '#123456',
        borderWidth: 0,
    }
    it('through paste and into the database', () => {
        expect(cloneElementData(styled as never, 'b', 0, 0)).toMatchObject(
            columns
        )
        expect(toComponentColumns({ ...styled })).toMatchObject(columns)
    })
    it('a preset without a key resets it', () => {
        expect(
            presetStylePatch({
                elementType: 'area',
                style: { stroke: '#111111' },
            })
        ).toMatchObject({ fillColor: null, strokeOpacity: null })
    })
})

describe('GeoJSON style keys', () => {
    it('round-trip', () => {
        const point = rec({
            componentType: 'point',
            fill: '#FF5630',
            icon: 'cafe',
            borderColor: '#000000',
            borderWidth: 0,
        })
        const out = stylePatch('point', styleProperties(point, 1), 1)
        expect(out).toEqual({
            ok: true,
            patch: {
                fill: '#FF5630',
                icon: 'cafe',
                borderColor: '#000000',
                borderWidth: 0,
            },
        })
    })
    it('fill colours only the inside when the area has its own stroke', () => {
        const whole = { stroke: '#000000', fill: '#00FF00' }
        expect(stylePatch('area', whole, 1)).toEqual({
            ok: true,
            patch: { stroke: '#000000', fillColor: '#00FF00' },
        })
        expect(stylePatch('area', { fill: '#00FF00' }, 1, whole)).toEqual({
            ok: true,
            patch: { fillColor: '#00FF00' },
        })
        expect(stylePatch('area', { fill: '#00FF00' }, 1)).toEqual({
            ok: true,
            patch: { stroke: '#00FF00' },
        })
    })
    it('an empty marker-symbol clears the icon, a malformed one is refused', () => {
        expect(stylePatch('point', { 'marker-symbol': '' }, 1)).toEqual({
            ok: true,
            patch: { icon: null },
        })
        expect(stylePatch('point', { 'marker-symbol': 'a b' }, 1).ok).toBe(
            false
        )
    })
})

describe('icon library', () => {
    it('parses every bundled file into a drawable path the database accepts', () => {
        const files = readdirSync('src/assets/mapmakericons').filter((f) =>
            f.endsWith('.svg')
        )
        expect(Object.keys(iconPaths)).toHaveLength(files.length)
        Object.entries(iconPaths).forEach(([name, d]) => {
            expect(name).toMatch(/^[A-Za-z0-9_-]{1,64}$/)
            expect(d).toMatch(/^[Mm][^&"]+$/)
        })
    })
    it('searches by word starts, best match first', () => {
        const names = ['bank', 'blood-bank', 'embankment', 'fire-station-JP']
        expect(searchIcons(names, 'bank')).toEqual(['bank', 'blood-bank'])
        expect(searchIcons(names, 'station fire')).toEqual(['fire-station-JP'])
        expect(searchIcons(names, '')).toEqual(names)
        expect(iconLabel('fire-station-JP')).toBe('Fire station (JP)')
    })
})
