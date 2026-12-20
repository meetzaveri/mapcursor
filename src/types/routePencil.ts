import type { Pt } from '../utils/roadGraph'

export interface RoutePencilStrokeDetail {
    points: Pt[]
    scale: number
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    preview: any
}
