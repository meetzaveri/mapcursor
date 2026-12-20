import { describe, expect, it } from 'vitest'
import { formatPlaceKind } from './placeKind'

describe('formatPlaceKind', () => {
    it('uses the generic label when the country has no override', () => {
        expect(formatPlaceKind('county', 'us')).toBe('County')
        expect(formatPlaceKind('state_district')).toBe('District')
    })

    it('calls a county a district in India', () => {
        expect(formatPlaceKind('county', 'in')).toBe('District')
        expect(formatPlaceKind('state_district', 'IN')).toBe('District')
    })

    it('calls counties and districts provinces in China', () => {
        expect(formatPlaceKind('county', 'cn')).toBe('Province')
        expect(formatPlaceKind('state_district', 'cn')).toBe('Province')
        expect(formatPlaceKind('district', 'cn')).toBe('Province')
        expect(formatPlaceKind('city', 'cn')).toBe('City')
    })
})
