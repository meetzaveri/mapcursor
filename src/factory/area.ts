import Main from './main'
import Two from 'two.js'
import { strokeTypeToDashes } from '../utils/misc'
import { areaFillFor } from '../utils/areaFill'
import {
    geometryPositions,
    geometryRings,
    isMultiRing,
    readGeometry,
} from '../utils/geometry'
import { makeRingPath } from './ringPath'
import type { ComponentMetadata } from '../types/base'

export interface AreaProperties {
    stroke?: string
    linewidth?: number
    strokeType?: string | null
    fillType?: string | null
    metadata?: ComponentMetadata | null
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShapeLike = any

export default class AreaFactory extends Main<AreaProperties> {
    path?: ShapeLike
    group?: ShapeLike

    createElement(): { group: ShapeLike; path: ShapeLike } {
        const two = this.two
        // Anchors must be relative to the same (truncated) origin the group
        // is translated to, or a float origin shifts the whole shape.
        const prevX = parseInt(String(this.x))
        const prevY = parseInt(String(this.y))
        const { stroke, linewidth, strokeType, fillType } = this.properties

        const geometry = readGeometry(this.properties)
        const path = isMultiRing(geometry)
            ? makeRingPath(geometryRings(geometry), prevX, prevY, true)
            : new (Two as ShapeLike).Path(
                  geometryPositions(geometry).map(
                      ([x, y]) =>
                          new (Two as ShapeLike).Anchor(x - prevX, y - prevY)
                  ),
                  true,
                  false
              )
        const strokeColor = stroke || '#A32D2D'
        path.stroke = strokeColor
        path.fill = areaFillFor(two, strokeColor, fillType, this.properties)
        path.linewidth = linewidth ? linewidth : 2
        path.dashes = strokeTypeToDashes(strokeType)

        this.path = path
        const group = two.makeGroup(path)
        group.translation.x = prevX
        group.translation.y = prevY
        this.group = group
        return { group: this.group, path }
    }
}
