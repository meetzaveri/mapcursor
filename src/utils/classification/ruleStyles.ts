import { AREA_FILL_TYPES, areaFillTypeToDb } from '../areaFill'
import { isIconName } from '../elementStyle'
import { readProperties, setProperties } from '../geometry'
import type { LegendPresetType } from '../../types/legend'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RecordLike = any

export type StyleValue = string | number

// The same names as the database CHECK on legends.classification.styleKey.
export type RuleStyleKey =
    | 'fillColor'
    | 'fillType'
    | 'fillOpacity'
    | 'strokeColor'
    | 'strokeWidth'
    | 'strokeOpacity'
    | 'strokeType'
    | 'radius'
    | 'borderColor'
    | 'borderWidth'
    | 'opacity'
    | 'icon'
    | 'iconSize'

export type RuleStyles = Partial<Record<RuleStyleKey, StyleValue>>

const STROKE_TYPES = ['solid', 'dashed', 'dotted']
const MAX_PX = 100
const MAX_RADIUS_M = 5_000_000
// Rules arrive from shared maps and imported files, and colours end up in SVG
// attributes, so nothing that could be a url() is accepted.
const COLOUR_RE = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]+)$/i

type Check = (value: unknown, type: LegendPresetType) => boolean

const isColour: Check = (v) => typeof v === 'string' && COLOUR_RE.test(v)
const between =
    (min: number, max: number): Check =>
    (v) =>
        typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const oneOf =
    (options: readonly string[]): Check =>
    (v) =>
        typeof v === 'string' && options.includes(v)
const isFraction = between(0, 1)
const isPx = between(0, MAX_PX)
const isRadius: Check = (v, type) =>
    between(0, type === 'circle' ? MAX_RADIUS_M : MAX_PX)(v, type) &&
    (v as number) > 0

interface RuleStyle {
    label: string
    types: readonly LegendPresetType[]
    accepts: Check
}

const LINEAR = ['area', 'route'] as const
const DISC = ['point', 'circle'] as const

export const RULE_STYLES: Record<RuleStyleKey, RuleStyle> = {
    fillColor: {
        label: 'fill colour',
        types: ['area', ...DISC],
        accepts: isColour,
    },
    fillType: {
        label: 'fill pattern',
        types: ['area'],
        accepts: oneOf(AREA_FILL_TYPES),
    },
    fillOpacity: {
        label: 'fill opacity',
        types: ['area'],
        accepts: isFraction,
    },
    strokeColor: { label: 'stroke colour', types: LINEAR, accepts: isColour },
    strokeWidth: { label: 'stroke width', types: LINEAR, accepts: isPx },
    strokeOpacity: {
        label: 'stroke opacity',
        types: LINEAR,
        accepts: isFraction,
    },
    strokeType: {
        label: 'stroke style',
        types: LINEAR,
        accepts: oneOf(STROKE_TYPES),
    },
    radius: { label: 'radius', types: DISC, accepts: isRadius },
    borderColor: { label: 'border colour', types: DISC, accepts: isColour },
    borderWidth: { label: 'border width', types: DISC, accepts: isPx },
    opacity: { label: 'opacity', types: DISC, accepts: isFraction },
    icon: { label: 'icon', types: DISC, accepts: isIconName },
    iconSize: {
        label: 'icon size',
        types: DISC,
        accepts: (v, t) => isPx(v, t) && (v as number) > 0,
    },
}

export function ruleStyleKeysFor(type: LegendPresetType): RuleStyleKey[] {
    return (Object.keys(RULE_STYLES) as RuleStyleKey[]).filter((key) =>
        RULE_STYLES[key].types.includes(type)
    )
}

export function isRuleStyleKey(
    key: unknown,
    type: LegendPresetType
): key is RuleStyleKey {
    return (
        typeof key === 'string' &&
        Object.hasOwn(RULE_STYLES, key) &&
        RULE_STYLES[key as RuleStyleKey].types.includes(type)
    )
}

export function parseStyleValue(
    type: LegendPresetType,
    key: RuleStyleKey,
    value: unknown
): StyleValue | null {
    return RULE_STYLES[key].accepts(value, type) ? (value as StyleValue) : null
}

// A point's radius is screen px, a radius map's is metres on the ground.
function radiusPatch(
    record: RecordLike,
    radius: number,
    unitsPerMeter: number | null
): RecordLike {
    if (record.componentType === 'point') return { pointRadius: radius }
    if (!unitsPerMeter) return {}
    const width = radius * 2 * unitsPerMeter
    return { width, height: width }
}

function fillPatch(record: RecordLike, colour: StyleValue): RecordLike {
    if (record.componentType === 'area') return { fillColor: colour }
    // A legacy point category pins the colour, so the rule has to clear it.
    const category = readProperties(record).category
    return {
        fill: colour,
        ...(category ? setProperties(record, { category: undefined }) : {}),
    }
}

// What the rules' styles mean in terms of a component record's own fields.
export function stylesToRecordPatch(
    record: RecordLike,
    styles: RuleStyles,
    unitsPerMeter: number | null
): RecordLike {
    const patch: RecordLike = {}
    if (styles.strokeColor !== undefined) {
        patch.stroke = styles.strokeColor
        // An area with no fill of its own borrows the outline's colour. A rule
        // for the outline must not change the fill along with it.
        if (record.componentType === 'area') {
            patch.fillColor = record.fillColor || record.stroke
        }
    }
    if (styles.fillColor !== undefined) {
        Object.assign(patch, fillPatch(record, styles.fillColor))
    }
    if (styles.fillType !== undefined) {
        patch.fillType = areaFillTypeToDb(styles.fillType)
    }
    if (styles.radius !== undefined) {
        Object.assign(
            patch,
            radiusPatch(record, styles.radius as number, unitsPerMeter)
        )
    }
    if (styles.fillOpacity !== undefined) patch.opacity = styles.fillOpacity
    if (styles.strokeWidth !== undefined) patch.linewidth = styles.strokeWidth
    ;(
        [
            'strokeOpacity',
            'strokeType',
            'borderColor',
            'borderWidth',
            'opacity',
            'icon',
            'iconSize',
        ] as const
    ).forEach((key) => {
        if (styles[key] !== undefined) patch[key] = styles[key]
    })
    return patch
}

const PROPERTY_STYLE_KEYS: Record<string, RuleStyleKey> = {
    fill: 'fillColor',
    stroke: 'strokeColor',
    linewidth: 'strokeWidth',
    pointRadius: 'radius',
    circleWidth: 'radius',
}

// The rule style that would hide an edit to this record property.
export function styleKeyOfProperty(
    type: LegendPresetType,
    property: string
): RuleStyleKey | null {
    if (type === 'area' && property === 'opacity') return 'fillOpacity'
    const key = PROPERTY_STYLE_KEYS[property] ?? property
    return isRuleStyleKey(key, type) ? key : null
}
