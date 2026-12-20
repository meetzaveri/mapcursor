import { armedPresetPatch } from './armedLegendPreset'
import { geometryFields, lineGeometry } from './geometry'
import type { Pt } from './roadGraph'
import type { ComponentRecord } from '../types/base'

interface RouteRecordOptions {
    id: string
    baseId: string
    vertices: Pt[]
    stroke: string
    linewidth: number
    strokeType: string | null
}

export function buildRouteRecord({
    id,
    baseId,
    vertices,
    stroke,
    linewidth,
    strokeType,
}: RouteRecordOptions): ComponentRecord {
    const rounded = vertices.map(({ x, y }) => ({
        x: Math.round(x),
        y: Math.round(y),
    }))
    return {
        id,
        componentType: 'route',
        stroke,
        linewidth,
        strokeType,
        children: {},
        ...geometryFields(lineGeometry(rounded)),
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
        fill: 'transparent',
        textColor: null,
        updatedBy: localStorage.getItem('userId'),
        ...armedPresetPatch('route'),
    }
}
