import {
    discFillOf,
    discSpecOf,
    getDisc,
    paintDiscShadows,
} from '../factory/disc'
import {
    buildCircleLabel,
    circleLabelOptions,
    getPointLabelNode,
} from '../factory/discLabel'
import { ELEMENT_RESTYLED_EVENT, POINT_LABEL_GAP } from '../constants/misc'
import { areaFillFor } from './areaFill'
import { groupOpacityOf, readOpacity } from './canvasUtils'
import { withOverlay } from './classification/styleOverlay'
import {
    computeCounterScale,
    resolveResist,
    scaleCircleParts,
} from './counterScale'
import {
    borderColorOf,
    borderWidthOf,
    contrastColour,
    iconOf,
    iconSizeOf,
    isPaintedType,
    pointRadiusOf,
    strokePaint,
} from './elementStyle'
import { paintIconLayer } from './mapIcons/iconLayer'
import { applyStrokeDashes } from './strokeDashes'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TwoLike = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShapeLike = any

function paintPath(
    two: TwoLike,
    path: ShapeLike,
    record: ShapeLike,
    camera: number
): void {
    const isArea = record.componentType === 'area'
    path.stroke = strokePaint(
        record,
        record.stroke || (isArea ? '#A32D2D' : '#3B82F6')
    )
    path.linewidth =
        (record.linewidth ?? (isArea ? 2 : 2.5)) *
        computeCounterScale(camera, resolveResist(record))
    applyStrokeDashes(path, record.strokeType, camera)
    if (isArea) {
        path.opacity = 1
        path.fill = areaFillFor(two, record.stroke, record.fillType, record)
    }
}

function paintScreenDisc(
    group: ShapeLike,
    disc: ShapeLike,
    record: ShapeLike
): void {
    const radius = pointRadiusOf(record)
    const borderWidth = borderWidthOf(record)
    disc.radius = radius
    disc.linewidth = borderWidth
    paintDiscShadows(group, radius + borderWidth / 2)
    const label = getPointLabelNode(group)
    if (label) label.translation.x = radius + POINT_LABEL_GAP
}

function paintGroundDisc(
    two: TwoLike,
    group: ShapeLike,
    disc: ShapeLike,
    record: ShapeLike
): void {
    disc.opacity = readOpacity(record)
    if (!record.width || disc.width === record.width) return
    disc.width = record.width
    disc.height = record.height || record.width
    buildCircleLabel(two, group, circleLabelOptions(record))
}

function paintDisc(
    two: TwoLike,
    group: ShapeLike,
    record: ShapeLike,
    camera: number
): void {
    const disc = getDisc(group)
    if (!disc) return
    const onGround = discSpecOf(record).radius === 'ground'
    disc.fill = discFillOf(record)
    disc.stroke = borderColorOf(record)
    if (onGround) paintGroundDisc(two, group, disc, record)
    else paintScreenDisc(group, disc, record)

    const name = iconOf(record)
    const colour = onGround
        ? borderColorOf(record)
        : contrastColour(discFillOf(record))
    paintIconLayer(
        two,
        group,
        name ? { name, size: iconSizeOf(record), colour } : null
    )
    if (onGround) scaleCircleParts(group, record, camera)
}

// Paints how a point, area, route or radius map looks: the record's own style
// with any data-driven rules on top. A point's opacity lives on its group,
// which selection also uses to hide members, so callers that change it set it
// themselves.
export function paintElement(
    two: TwoLike,
    group: ShapeLike,
    ownRecord: ShapeLike,
    camera: number = two?.scene?.scale ?? 1
): void {
    if (!group || !ownRecord) return
    const record = withOverlay(ownRecord)
    switch (record.componentType) {
        case 'area':
        case 'route': {
            const path = group.children?.[0]
            if (path) paintPath(two, path, record, camera)
            break
        }
        case 'point':
        case 'circle':
            paintDisc(two, group, record, camera)
            break
    }
}

// For a live element whose elementData already holds its new style. Also sets
// a point's opacity, unless a selected group is hiding it. The event
// lets an open selection box follow a size change.
export function repaintElement(two: TwoLike, group: ShapeLike): void {
    const record = group?.elementData
    if (!isPaintedType(record?.componentType)) return
    paintElement(two, group, record)
    if (record.componentType === 'point' && !hiddenByGroup(two, group)) {
        group.opacity = groupOpacityOf(record)
    }
    announceRestyle(record.id)
}

// While a group is selected its members are hidden at opacity 0 and copies
// inside the group stand in for them.
function groupedIds(two: TwoLike): Set<string> {
    const ids = new Set<string>()
    two?.scene?.children?.forEach((node: ShapeLike) => {
        if (!node?.elementData?.isGroupSelector) return
        node.elementData.children?.forEach((c: ShapeLike) => ids.add(c?.id))
    })
    return ids
}

function hiddenByGroup(
    two: TwoLike,
    group: ShapeLike,
    grouped: ReadonlySet<string> = groupedIds(two)
): boolean {
    return group.parent === two?.scene && grouped.has(group.elementData?.id)
}

// Repaints the given objects, and their copies inside a selected group.
export function repaintByIds(two: TwoLike, ids: ReadonlySet<string>): void {
    if (ids.size === 0 || !two?.scene) return
    const grouped = groupedIds(two)
    const paint = (node: ShapeLike): void => {
        const record = node?.elementData
        if (!ids.has(record?.id) || !isPaintedType(record.componentType)) return
        paintElement(two, node, record)
        if (
            record.componentType === 'point' &&
            !hiddenByGroup(two, node, grouped)
        ) {
            node.opacity = groupOpacityOf(record)
        }
        announceRestyle(record.id)
    }
    two.scene.children.forEach((node: ShapeLike) => {
        if (node?.elementData?.isGroupSelector) {
            node.children?.forEach(paint)
        } else paint(node)
    })
}

function announceRestyle(id: string): void {
    if (typeof window === 'undefined') return
    window.dispatchEvent(
        new CustomEvent(ELEMENT_RESTYLED_EVENT, { detail: { id } })
    )
}
