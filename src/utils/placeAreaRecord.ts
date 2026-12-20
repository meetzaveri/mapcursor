import { geometryFields, polygonGeometry } from './geometry'
import type { ComponentRecord } from '../types/base'

export const PLACE_AREA_STYLE = {
    stroke: '#FF5360',
    linewidth: 2,
    strokeType: 'dotted',
    opacity: 0.3,
} as const

interface PlaceAreaRecordOptions {
    id: string
    baseId: string
    outline: { x: number; y: number }[]
}

export function buildPlaceAreaRecord({
    id,
    baseId,
    outline,
}: PlaceAreaRecordOptions): ComponentRecord {
    const ring = outline.map(({ x, y }) => ({
        x: Math.round(x),
        y: Math.round(y),
    }))
    return {
        id,
        componentType: 'area',
        ...PLACE_AREA_STYLE,
        fillType: null,
        children: {},
        ...geometryFields(polygonGeometry(ring)),
        x1: 0,
        x2: 0,
        y1: 0,
        y2: 0,
        width: 0,
        height: 0,
        baseId,
        baseName: null,
        isDummy: null,
        createdAt: null,
        fill: PLACE_AREA_STYLE.stroke,
        textColor: null,
        updatedBy: localStorage.getItem('userId'),
    }
}
