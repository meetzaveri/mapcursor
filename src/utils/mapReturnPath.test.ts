import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readMapPath, rememberMapPath } from './mapReturnPath'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
})

describe('map return path', () => {
    beforeEach(() => store.clear())

    it('falls back to the new-map page when nothing is stored', () => {
        expect(readMapPath()).toBe('/')
    })

    it('returns to the shared map the user was on', () => {
        rememberMapPath('/map/abc-123')
        expect(readMapPath()).toBe('/map/abc-123')
    })

    it('ignores pages that are not maps', () => {
        rememberMapPath('/map/abc-123')
        rememberMapPath('/privacy')
        rememberMapPath('/map/abc/extra')
        expect(readMapPath()).toBe('/map/abc-123')
    })

    it('rejects a tampered stored value', () => {
        store.set('mapcursor:lastMapPath', 'https://evil.example')
        expect(readMapPath()).toBe('/')
    })
})
