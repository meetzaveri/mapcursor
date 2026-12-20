import { createFlyPath, easeInOutCubic, flyDurationMs } from './flyPath'
import type { CameraView } from './flyPath'

export interface CameraFlightHost {
    element: HTMLElement
    readView: () => CameraView | null
    applyView: (view: CameraView) => void
    settle: () => void
}

export interface CameraFlight {
    fly: (to: CameraView, onDone?: (completed: boolean) => void) => void
    cancel: () => void
}

const INTERRUPTS = ['pointerdown', 'wheel', 'touchstart'] as const

const prefersReducedMotion = (): boolean =>
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function createCameraFlight(host: CameraFlightHost): CameraFlight {
    let frame: number | null = null
    let finish: ((completed: boolean) => void) | null = null

    const detach = (): void => {
        INTERRUPTS.forEach((type) =>
            host.element.removeEventListener(type, interrupt, true)
        )
    }

    const end = (completed: boolean): void => {
        if (frame !== null) cancelAnimationFrame(frame)
        frame = null
        detach()
        const done = finish
        finish = null
        host.settle()
        done?.(completed)
    }

    function interrupt(): void {
        if (finish) end(false)
    }

    const cancel = (): void => {
        if (finish) end(false)
    }

    const fly: CameraFlight['fly'] = (to, onDone) => {
        cancel()
        const from = host.readView()
        if (!from || prefersReducedMotion()) {
            host.applyView(to)
            host.settle()
            onDone?.(true)
            return
        }

        const path = createFlyPath(from, to)
        const duration = flyDurationMs(path)
        const startedAt = performance.now()
        finish = onDone ?? ((): void => undefined)
        INTERRUPTS.forEach((type) =>
            host.element.addEventListener(type, interrupt, {
                capture: true,
                passive: true,
            })
        )

        const step = (now: number): void => {
            const t = Math.min(1, (now - startedAt) / duration)
            host.applyView(path.at(easeInOutCubic(t)))
            if (t >= 1) {
                end(true)
                return
            }
            frame = requestAnimationFrame(step)
        }
        frame = requestAnimationFrame(step)
    }

    return { fly, cancel }
}
