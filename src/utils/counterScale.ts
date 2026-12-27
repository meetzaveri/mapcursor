import { DEFAULT_RESIST, IMAGE_RESIST, TEXT_RESIST } from '../constants/misc'
import { CIRCLE_LABEL_FLAG } from '../factory/discLabel'
import { readProperties } from './geometry'
import { applyStrokeDashes } from './strokeDashes'
import {
    ICON_LAYER_FLAG,
    borderWidthOf,
    getIconLayer,
    iconSizeOf,
} from './elementStyle'
import { withOverlay } from './classification/styleOverlay'
import { lineHeightFor } from './textLayout'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShapeLike = any

export function computeCounterScale(
    zuiScale: number,
    resist: number = DEFAULT_RESIST
): number {
    if (!Number.isFinite(zuiScale) || zuiScale <= 0) return 1
    return 1 / Math.pow(zuiScale, resist)
}

const GROUP_SCALED_TYPES: ReadonlySet<string> = new Set([
    'point',
    'text',
    'image',
])
const STROKE_SCALED_TYPES: ReadonlySet<string> = new Set(['area', 'route'])

function defaultResistFor(type: string): number {
    if (type === 'image') return IMAGE_RESIST
    return type === 'text' ? TEXT_RESIST : DEFAULT_RESIST
}

export function resolveResist(item: ShapeLike): number {
    const type = item?.componentType
    if (type === 'text' && item?.zoomResistant === false) return 0
    const resist = readProperties(item).resist
    return typeof resist === 'number' ? resist : defaultResistFor(type)
}

export function circleLabelScale(
    item: ShapeLike,
    zuiScale: number | undefined
): number {
    const camera = readProperties(item).labelCameraScale
    if (typeof camera === 'number' && Number.isFinite(camera) && camera > 0) {
        return 1 / camera
    }
    return computeCounterScale(zuiScale ?? 1, TEXT_RESIST)
}

export function isStrokeScaled(item: ShapeLike): boolean {
    const type = item?.componentType
    if (STROKE_SCALED_TYPES.has(type)) return true
    return type === 'pencil'
}

// A radius map's disc is ground truth and never scales, but its border and
// icon are chrome: they hold their screen size like a route's stroke.
export function scaleCircleParts(
    group: ShapeLike,
    item: ShapeLike,
    zuiScale: number
): void {
    const factor = computeCounterScale(zuiScale)
    const disc = group?.children?.[0]
    if (disc) disc.linewidth = borderWidthOf(item) * factor
    const icon = getIconLayer(group)
    if (!icon) return
    icon.scale = factor
    const label = group.children.find((c: ShapeLike) => c?.[CIRCLE_LABEL_FLAG])
    const lines = label?.children?.length ?? 0
    const labelHeight = lines
        ? lines *
          lineHeightFor(label.children[0].size) *
          circleLabelScale(item, zuiScale)
        : 0
    icon.translation.y = lines
        ? -(labelHeight + iconSizeOf(item) * factor) / 2
        : 0
}

export function applyCounterScaleToCopy(
    copy: ShapeLike,
    ownRecord: ShapeLike,
    zuiScale: number | undefined
): void {
    if (!copy || !zuiScale) return
    const item = withOverlay(ownRecord)
    const type = item?.componentType
    const isCircle = type === 'circle'
    if (!GROUP_SCALED_TYPES.has(type) && !isStrokeScaled(item) && !isCircle) {
        return
    }

    const factor = computeCounterScale(zuiScale, resolveResist(item))

    if (GROUP_SCALED_TYPES.has(type)) {
        copy.scale = factor
        return
    }

    const base = item?.linewidth ?? 2
    const labelFactor = circleLabelScale(item, zuiScale)
    copy.children?.forEach((child: ShapeLike) => {
        if (child?.[CIRCLE_LABEL_FLAG]) {
            child.scale = labelFactor
            return
        }
        if (isCircle || child?.[ICON_LAYER_FLAG]) return
        if (typeof child?.linewidth === 'number') {
            child.linewidth = base * factor
            if (typeof child?.value !== 'string') {
                applyStrokeDashes(child, item?.strokeType, zuiScale)
            }
        }
    })
    if (isCircle) scaleCircleParts(copy, item, zuiScale)
}

export function applyCounterScaleToCopies(
    group: ShapeLike,
    zuiScale: number | undefined
): void {
    group?.children?.forEach((child: ShapeLike) => {
        if (child?.elementData) {
            applyCounterScaleToCopy(child, child.elementData, zuiScale)
        }
    })
}
