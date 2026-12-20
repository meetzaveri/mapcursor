import {
    DEFAULT_RESIST,
    ELEMENT_DEFAULTS,
    POINT_COLOR,
    POINT_RADIUS,
    pointLabelSizeFor,
} from '../constants/misc'
import { armedPresetPatch } from './armedLegendPreset'
import { geometryFields, pointGeometry } from './geometry'
import type { ComponentRecord } from '../types/base'

interface PointRecordOptions {
    id: string
    baseId: string
    x?: number
    y?: number
    label?: string
    textSize?: string | null
    textFontFamily?: string | null
}

export function buildPointRecord({
    id,
    baseId,
    x = -9999,
    y = -9999,
    label = '',
    textSize,
    textFontFamily,
}: PointRecordOptions): ComponentRecord {
    return {
        id,
        componentType: 'point',
        linewidth: ELEMENT_DEFAULTS.point.linewidth,
        strokeType: null,
        stroke: POINT_COLOR,
        children: {},
        ...geometryFields(pointGeometry(x, y), {
            label,
            resist: DEFAULT_RESIST,
            textFontSize: pointLabelSizeFor(textSize),
            ...(textFontFamily && { textFontFamily }),
        }),
        x1: 0,
        x2: 0,
        y1: 0,
        y2: 0,
        baseId,
        baseName: null,
        isDummy: null,
        createdAt: null,
        width: POINT_RADIUS * 2,
        height: POINT_RADIUS * 2,
        fill: POINT_COLOR,
        textColor: null,
        updatedBy: localStorage.getItem('userId'),
        ...armedPresetPatch('point'),
    }
}
