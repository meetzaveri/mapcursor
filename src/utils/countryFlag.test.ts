import { describe, expect, it } from 'vitest'
import { countryFlag } from './countryFlag'

describe('countryFlag', () => {
    it('maps an ISO alpha-2 code to its flag emoji', () => {
        expect(countryFlag('in')).toBe('🇮🇳')
        expect(countryFlag('US')).toBe('🇺🇸')
    })

    it('returns empty for missing or malformed codes', () => {
        expect(countryFlag(undefined)).toBe('')
        expect(countryFlag('')).toBe('')
        expect(countryFlag('usa')).toBe('')
        expect(countryFlag('1a')).toBe('')
    })
})
