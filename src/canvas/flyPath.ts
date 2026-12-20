export interface CameraView {
    x: number
    y: number
    width: number
}

export interface FlyPath {
    length: number
    at: (t: number) => CameraView
}

const RHO = Math.SQRT2
const EPSILON = 1e-6

export function createFlyPath(from: CameraView, to: CameraView): FlyPath {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const u1 = Math.hypot(dx, dy)
    const w0 = from.width
    const w1 = to.width
    const rho2 = RHO * RHO

    if (u1 < EPSILON * Math.max(w0, w1)) {
        const k = Math.log(w1 / w0)
        return {
            length: Math.abs(k) / RHO,
            at: (t) => ({
                x: from.x + dx * t,
                y: from.y + dy * t,
                width: w0 * Math.exp(k * t),
            }),
        }
    }

    const b = (w: number, sign: number): number =>
        (w1 * w1 - w0 * w0 + sign * rho2 * rho2 * u1 * u1) / (2 * w * rho2 * u1)
    const r = (bi: number): number => Math.log(Math.sqrt(bi * bi + 1) - bi)
    const r0 = r(b(w0, 1))
    const r1 = r(b(w1, -1))
    const length = (r1 - r0) / RHO

    return {
        length,
        at: (t) => {
            if (t >= 1) return { ...to }
            const s = t * length
            const coshR0 = Math.cosh(r0)
            const u =
                (w0 / rho2) * (coshR0 * Math.tanh(RHO * s + r0) - Math.sinh(r0))
            const ratio = u / u1
            return {
                x: from.x + dx * ratio,
                y: from.y + dy * ratio,
                width: (w0 * coshR0) / Math.cosh(RHO * s + r0),
            }
        },
    }
}

export function easeInOutCubic(t: number): number {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

const MS_PER_UNIT = 650
const MIN_DURATION_MS = 450
const MAX_DURATION_MS = 2400

export function flyDurationMs(path: FlyPath): number {
    return Math.min(
        MAX_DURATION_MS,
        Math.max(MIN_DURATION_MS, path.length * MS_PER_UNIT)
    )
}
