const MAP_RETURN_PATH_KEY = 'mapcursor:lastMapPath'

const isMapPath = (path: string): boolean =>
    path === '/' || /^\/map\/[^/]+$/.test(path)

export function rememberMapPath(pathname: string): void {
    if (!isMapPath(pathname)) return
    try {
        localStorage.setItem(MAP_RETURN_PATH_KEY, pathname)
    } catch {
        return
    }
}

export function readMapPath(): string {
    try {
        const stored = localStorage.getItem(MAP_RETURN_PATH_KEY)
        return stored && isMapPath(stored) ? stored : '/'
    } catch {
        return '/'
    }
}
