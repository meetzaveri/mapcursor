import Main from './main'
import Two from 'two.js'
import {
    POINT_BORDER_COLOR,
    POINT_BORDER_WIDTH,
    POINT_COLOR,
    POINT_RADIUS,
    POINT_SHADOW_LAYERS,
    POINT_SHADOW_OFFSET_Y,
} from '../constants/misc'
import { readProperties } from '../utils/geometry'
import {
    buildCircleLabel,
    buildPointLabel,
    circleLabelOptions,
} from './discLabel'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShapeLike = any

export const POINT_CHROME_FLAG = '__mcPointChrome'
export const POINT_SHADOW_FLAG = '__mcPointShadow'

// A point and a radius map are both a disc with a border, an icon and a
// label. What differs is what the radius means: a point's is screen pixels
// (`pointRadius`), a radius map's is ground distance (`width` / 2, in surface
// units), so it grows and shrinks with the map.
export interface DiscSpec {
    radius: 'screen' | 'ground'
    label: 'beside' | 'inside'
    shadow: boolean
}

const POINT_SPEC: DiscSpec = {
    radius: 'screen',
    label: 'beside',
    shadow: true,
}
const RADIUS_MAP_SPEC: DiscSpec = {
    radius: 'ground',
    label: 'inside',
    shadow: false,
}

export function discSpecOf(record: ShapeLike): DiscSpec {
    return record?.componentType === 'circle' ? RADIUS_MAP_SPEC : POINT_SPEC
}

export function discFillOf(record: ShapeLike): string {
    if (discSpecOf(record).radius === 'ground') return record?.fill || '#fff'
    if (readProperties(record).category) return POINT_COLOR
    return record?.fill || record?.stroke || POINT_COLOR
}

export function getDisc(group: ShapeLike): ShapeLike | null {
    const children = group?.children ?? []
    return (
        children.find(
            (c: ShapeLike) => !c?.[POINT_CHROME_FLAG] && !c?.[POINT_SHADOW_FLAG]
        ) ?? null
    )
}

function buildShadows(group: ShapeLike): void {
    const ringOuter = POINT_RADIUS + POINT_BORDER_WIDTH / 2
    POINT_SHADOW_LAYERS.forEach(({ spread, alpha }) => {
        const shadow = new (Two as ShapeLike).Circle(
            0,
            POINT_SHADOW_OFFSET_Y,
            ringOuter + spread
        )
        shadow.fill = `rgba(0,0,0,${alpha})`
        shadow.noStroke()
        shadow[POINT_SHADOW_FLAG] = true
        group.add(shadow)
    })
}

export function paintDiscShadows(group: ShapeLike, ringOuter: number): void {
    const shadows = Array.from(
        (group?.children ?? []) as ArrayLike<ShapeLike>
    ).filter((c) => c?.[POINT_SHADOW_FLAG])
    shadows.forEach((shadow, i) => {
        shadow.radius = ringOuter + (POINT_SHADOW_LAYERS[i]?.spread ?? 0)
    })
}

function buildDisc(record: ShapeLike, spec: DiscSpec): ShapeLike {
    const fill = discFillOf(record)
    if (spec.radius === 'ground') {
        const width = record?.width || 100
        const height = record?.height || 100
        const disc = new (Two as ShapeLike).Ellipse(0, 0, width / 2, height / 2)
        disc.fill = fill
        disc.stroke = record?.stroke || record?.fill || '#3A342C'
        disc.linewidth = 0
        return disc
    }
    const disc = new (Two as ShapeLike).Circle(0, 0, POINT_RADIUS)
    disc.fill = fill
    disc.stroke = POINT_BORDER_COLOR
    disc.linewidth = POINT_BORDER_WIDTH
    return disc
}

// Replaces everything in the group except selection chrome. Sizes and styles
// that come from the record's own columns are paintElement's job.
export function buildDiscVisual(
    two: ShapeLike,
    group: ShapeLike,
    record: ShapeLike
): void {
    const spec = discSpecOf(record)
    const existing: ShapeLike[] = [...(group.children || [])]
    existing.forEach((child: ShapeLike) => {
        if (child?.[POINT_CHROME_FLAG]) return
        group.remove(child)
    })
    if (spec.shadow) buildShadows(group)
    group.add(buildDisc(record, spec))
    if (spec.label === 'beside') buildPointLabel(group, record)
    else buildCircleLabel(two, group, circleLabelOptions(record))
}

export default class DiscFactory extends Main<ShapeLike> {
    createElement(): { group: ShapeLike; disc: ShapeLike } {
        const group = this.two.makeGroup()
        buildDiscVisual(this.two, group, this.properties)
        group.translation.x = parseInt(String(this.x))
        group.translation.y = parseInt(String(this.y))
        return { group, disc: getDisc(group) }
    }
}
