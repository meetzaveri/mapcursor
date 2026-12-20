let preload: Promise<unknown> | null = null

export function preloadMapBackdrop(): void {
    preload ??= Promise.all([
        import('./mapBackdrop'),
        import('maplibre-gl'),
        import('maplibre-gl/dist/maplibre-gl.css'),
        import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'),
    ]).catch(() => undefined)
}
