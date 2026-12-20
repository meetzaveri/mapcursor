import type { CameraChangeEvent } from '../types/base'

type CameraListener = (camera: CameraChangeEvent) => void

export interface CameraFeed {
    last: () => CameraChangeEvent | null
    publish: (camera: CameraChangeEvent) => void
    subscribe: (listener: CameraListener) => () => void
}

export function createCameraFeed(): CameraFeed {
    let latest: CameraChangeEvent | null = null
    const listeners = new Set<CameraListener>()
    return {
        last: () => latest,
        publish: (camera) => {
            latest = camera
            listeners.forEach((listener) => listener(camera))
        },
        subscribe: (listener) => {
            listeners.add(listener)
            return (): void => {
                listeners.delete(listener)
            }
        },
    }
}
